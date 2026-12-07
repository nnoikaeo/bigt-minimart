/**
 * JSON implementation of IBillPaymentRepository (DATA_BACKEND=json, the default).
 * Data: public/data/bill-payment-{transactions,summaries,balances,favorites}.json
 *
 * The workflow rules come from bill-payment-flows.ts, which the Firestore repository uses too.
 */

import { promises as fs } from 'fs'
import { join } from 'path'
import type {
  BillPaymentApprovalInput,
  BillPaymentAuditInput,
  BillPaymentTransaction,
  BillPaymentDailySummary,
  BillPaymentBalance,
  BillPaymentFavorite,
  IBillPaymentRepository,
} from '~/types/bill-payment'
import {
  completeStep1Flow,
  completeStep2Flow,
  newBalance,
  newDailySummary,
  newFavoriteId,
  newTransactionId,
  recalculatedBalance,
  submitAuditFlow,
  submitOwnerApprovalFlow,
  withOpeningBalance,
} from './bill-payment-flows'

export class BillPaymentJsonRepository implements IBillPaymentRepository {
  private transactions: BillPaymentTransaction[] = []
  private summaries: BillPaymentDailySummary[] = []
  private balances: BillPaymentBalance[] = []
  private favorites: BillPaymentFavorite[] = []

  private transactionsFile: string
  private summariesFile: string
  private balancesFile: string
  private favoritesFile: string

  /** Number of save() calls — runInTransaction uses it to know whether a failed unit wrote files */
  private saveCount = 0
  /** runInTransaction queue: one unit of work at a time */
  private lock: Promise<unknown> = Promise.resolve()

  /** @param dataDir folder with the JSON files (default `public/data`; tests pass a temp folder) */
  constructor(private dataDir: string = join(process.cwd(), 'public', 'data')) {
    this.transactionsFile = join(dataDir, 'bill-payment-transactions.json')
    this.summariesFile = join(dataDir, 'bill-payment-summaries.json')
    this.balancesFile = join(dataDir, 'bill-payment-balances.json')
    this.favoritesFile = join(dataDir, 'bill-payment-favorites.json')
  }

  /**
   * Run `fn` as one unit of work: units run one at a time (no interleaving between requests),
   * and when `fn` throws after writing, the data is put back as it was before `fn` and saved.
   * Do not call runInTransaction again inside `fn` (it would wait for itself).
   */
  async runInTransaction<T>(fn: (repo: IBillPaymentRepository) => Promise<T>): Promise<T> {
    const unit = async (): Promise<T> => {
      await this.init()
      const before = structuredClone({
        transactions: this.transactions,
        summaries: this.summaries,
        balances: this.balances,
        favorites: this.favorites,
      })
      const savesBefore = this.saveCount
      try {
        return await fn(this)
      } catch (error) {
        this.transactions = before.transactions
        this.summaries = before.summaries
        this.balances = before.balances
        this.favorites = before.favorites
        if (this.saveCount !== savesBefore) {
          try {
            await this.save()
          } catch (saveError) {
            console.error('❌ [bill-payment] Could not roll back JSON files:', saveError)
          }
        }
        throw error
      }
    }
    const result = this.lock.then(unit, unit)
    this.lock = result.catch(() => undefined)
    return result
  }

  // ─── Init & Persistence ──────────────────────────────────────────────────────

  async init(): Promise<void> {
    const load = async <T>(file: string): Promise<T[]> => {
      try {
        return JSON.parse(await fs.readFile(file, 'utf-8')) as T[]
      } catch {
        return []
      }
    }
    this.transactions = await load<BillPaymentTransaction>(this.transactionsFile)
    this.summaries = await load<BillPaymentDailySummary>(this.summariesFile)
    this.balances = await load<BillPaymentBalance>(this.balancesFile)
    this.favorites = await load<BillPaymentFavorite>(this.favoritesFile)

    console.log(`✅ [bill-payment] Loaded ${this.transactions.length} transactions`)
    console.log(`✅ [bill-payment] Loaded ${this.summaries.length} summaries`)
    console.log(`✅ [bill-payment] Loaded ${this.balances.length} balance records`)
    console.log(`✅ [bill-payment] Loaded ${this.favorites.length} favorites`)
  }

  private async save(): Promise<void> {
    this.saveCount++
    try {
      await fs.mkdir(this.dataDir, { recursive: true })
      await fs.writeFile(this.transactionsFile, JSON.stringify(this.transactions, null, 2), 'utf-8')
      await fs.writeFile(this.summariesFile, JSON.stringify(this.summaries, null, 2), 'utf-8')
      await fs.writeFile(this.balancesFile, JSON.stringify(this.balances, null, 2), 'utf-8')
      await fs.writeFile(this.favoritesFile, JSON.stringify(this.favorites, null, 2), 'utf-8')
    } catch (error) {
      console.error('❌ [bill-payment] Failed to save:', error)
      throw new Error('Failed to save bill payment data')
    }
  }

  // ─── Transactions ─────────────────────────────────────────────────────────────

  async getTransaction(id: string): Promise<BillPaymentTransaction> {
    const txn = this.transactions.find(t => t.id === id)
    if (!txn) throw new Error(`Transaction ${id} not found`)
    return txn
  }

  async getTransactionsByDate(date: string): Promise<BillPaymentTransaction[]> {
    return this.transactions.filter(t => t.date === date)
  }

  async getTransactionsByDateRange(
    startDate: string,
    endDate: string
  ): Promise<BillPaymentTransaction[]> {
    const start = new Date(startDate + 'T00:00:00')
    const end = new Date(endDate + 'T23:59:59')
    return this.transactions.filter(t => {
      const d = new Date(t.date + 'T00:00:00')
      return d >= start && d <= end
    })
  }

  async addTransaction(
    data: Omit<BillPaymentTransaction, 'id'>
  ): Promise<BillPaymentTransaction> {
    const id = newTransactionId()
    const newTxn: BillPaymentTransaction = { ...data, id }

    this.transactions.push(newTxn)
    this.recalculateBalance(data.date)

    await this.save()
    console.log(`✅ [bill-payment] Added transaction: ${id}`)
    return newTxn
  }

  async updateTransaction(
    id: string,
    updates: Partial<BillPaymentTransaction>
  ): Promise<BillPaymentTransaction> {
    const index = this.transactions.findIndex(t => t.id === id)
    if (index === -1) throw new Error(`Transaction ${id} not found`)

    const existing = this.transactions[index]!
    const updated: BillPaymentTransaction = { ...existing, ...updates, id: existing.id }
    this.transactions[index] = updated

    this.recalculateBalance(existing.date)

    await this.save()
    console.log(`✅ [bill-payment] Updated transaction: ${id}`)
    return updated
  }

  async deleteTransaction(id: string): Promise<void> {
    const txn = this.transactions.find(t => t.id === id)
    if (!txn) throw new Error(`Transaction ${id} not found`)

    this.transactions = this.transactions.filter(t => t.id !== id)

    this.recalculateBalance(txn.date)
    await this.save()
    console.log(`✅ [bill-payment] Deleted transaction: ${id}`)
  }

  // ─── Balance ──────────────────────────────────────────────────────────────────

  /** Recompute the day's balance in memory (creates it when missing); the caller saves */
  private recalculateBalance(date: string): void {
    const idx = this.balances.findIndex(b => b.date === date)
    const balance = idx === -1 ? newBalance(date) : this.balances[idx]!
    const updated = recalculatedBalance(balance, this.transactions)
    if (idx === -1) this.balances.push(updated)
    else this.balances[idx] = updated
  }

  async getCurrentBalance(date: string): Promise<BillPaymentBalance> {
    return this.balances.find(b => b.date === date) ?? this.initializeBalance(date)
  }

  async initializeBalance(date: string): Promise<BillPaymentBalance> {
    const existing = this.balances.find(b => b.date === date)
    if (existing) return existing

    const balance = newBalance(date)
    this.balances.push(balance)
    await this.save()
    console.log(`✅ [bill-payment] Initialized balance for ${date}`)
    return balance
  }

  async setOpeningBalance(
    date: string,
    amount: number,
    source: 'carryover' | 'manual',
    userId?: string
  ): Promise<BillPaymentBalance> {
    const idx = this.balances.findIndex(b => b.date === date)
    const balance = withOpeningBalance(idx === -1 ? newBalance(date) : this.balances[idx]!, amount, source, userId)
    if (idx === -1) this.balances.push(balance)
    else this.balances[idx] = balance

    this.recalculateBalance(date)
    await this.save()
    return this.balances.find(b => b.date === date)!
  }

  async getPreviousDayBalance(date: string): Promise<BillPaymentBalance | null> {
    const sorted = this.balances
      .filter(b => b.date < date && b.openingBalanceSource != null)
      .sort((a, b) => b.date.localeCompare(a.date))
    return sorted[0] || null
  }

  // ─── Summaries ────────────────────────────────────────────────────────────────

  async getAllSummaries(): Promise<BillPaymentDailySummary[]> {
    return [...this.summaries].sort((a, b) => b.date.localeCompare(a.date))
  }

  async getDailySummary(date: string): Promise<BillPaymentDailySummary | null> {
    return this.summaries.find(s => s.date === date) || null
  }

  async createDailySummary(date: string): Promise<BillPaymentDailySummary> {
    const existing = this.summaries.find(s => s.date === date)
    if (existing) return existing

    const summary = newDailySummary(date)
    this.summaries.push(summary)
    await this.save()
    console.log(`✅ [bill-payment] Created summary for ${date}`)
    return summary
  }

  async updateDailySummary(
    date: string,
    updates: Partial<BillPaymentDailySummary>
  ): Promise<BillPaymentDailySummary> {
    const index = this.summaries.findIndex(s => s.date === date)
    if (index === -1) throw new Error(`Summary for ${date} not found`)

    const existing = this.summaries[index]!
    const updated: BillPaymentDailySummary = {
      ...existing,
      ...updates,
      id: existing.id,
      date: existing.date,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    }
    this.summaries[index] = updated
    await this.save()
    console.log(`✅ [bill-payment] Updated summary for ${date}`)
    return updated
  }

  // ─── Workflow Steps ───────────────────────────────────────────────────────────

  async completeStep1(date: string, userId: string, userName: string): Promise<BillPaymentDailySummary> {
    return completeStep1Flow(this, date, userId, userName)
  }

  async completeStep2(date: string, step2Data: Partial<BillPaymentDailySummary>): Promise<BillPaymentDailySummary> {
    return completeStep2Flow(this, date, step2Data)
  }

  async submitAudit(date: string, auditData: BillPaymentAuditInput): Promise<BillPaymentDailySummary> {
    return submitAuditFlow(this, date, auditData)
  }

  async submitOwnerApproval(date: string, approvalData: BillPaymentApprovalInput): Promise<BillPaymentDailySummary> {
    return submitOwnerApprovalFlow(this, date, approvalData)
  }

  // ─── Favorites ───────────────────────────────────────────────────────────────

  async getFavorites(): Promise<BillPaymentFavorite[]> {
    return [...this.favorites].sort((a, b) => a.tab - b.tab || a.order - b.order)
  }

  async getFavoritesByTab(tab: 1 | 2 | 3 | 4 | 5): Promise<BillPaymentFavorite[]> {
    return this.favorites
      .filter(f => f.tab === tab)
      .sort((a, b) => a.order - b.order)
  }

  async addFavorite(data: Omit<BillPaymentFavorite, 'id' | 'createdAt'>): Promise<BillPaymentFavorite> {
    const tabItems = this.favorites.filter(f => f.tab === data.tab)
    if (tabItems.length >= 10) {
      throw new Error(`Tab #${data.tab} is full (max 10 favorites)`)
    }
    const newFav: BillPaymentFavorite = {
      ...data,
      id: newFavoriteId(),
      createdAt: new Date().toISOString(),
    }
    this.favorites.push(newFav)
    await this.save()
    return newFav
  }

  async updateFavorite(
    id: string,
    data: Partial<Omit<BillPaymentFavorite, 'id' | 'createdAt'>>
  ): Promise<BillPaymentFavorite> {
    const idx = this.favorites.findIndex(f => f.id === id)
    if (idx === -1) throw new Error(`Favorite ${id} not found`)
    this.favorites[idx] = { ...this.favorites[idx]!, ...data }
    await this.save()
    return this.favorites[idx]!
  }

  async deleteFavorite(id: string): Promise<void> {
    const idx = this.favorites.findIndex(f => f.id === id)
    if (idx === -1) throw new Error(`Favorite ${id} not found`)
    this.favorites.splice(idx, 1)
    await this.save()
  }
}

export const billPaymentJsonRepository = new BillPaymentJsonRepository()
