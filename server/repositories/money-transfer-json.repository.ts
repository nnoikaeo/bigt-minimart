/**
 * JSON Repository Implementation for Money Transfer Service
 * ✅ Used during development
 * 📝 Uses local JSON files for data storage
 * 🔄 Can be swapped with FirestoreRepository later without changing stores/components
 */

import { promises as fs } from 'fs'
import { join } from 'path'
import type {
  MoneyTransferTransaction,
  MoneyTransferDailySummary,
  MoneyTransferBalance,
  FavoriteTransfer,
  IMoneyTransferRepository,
} from '~/types/repositories'
import {
  completeDraftTransactionFlow,
  completeStep1Flow,
  completeStep2Flow,
  newBalance,
  newDailySummary,
  newFavoriteId,
  newTransactionId,
  requestCorrectionFlow,
  setOpeningBalanceFlow,
  validateTransaction,
} from './money-transfer-flows'

/**
 * JSON Repository for Money Transfer Service
 * - Loads/saves data from/to JSON files
 * - Perfect for development and testing
 * - Can be replaced with Firestore version later
 */
export class MoneyTransferJsonRepository implements IMoneyTransferRepository {
  private transactions: MoneyTransferTransaction[] = []
  private summaries: MoneyTransferDailySummary[] = []
  private balances: MoneyTransferBalance[] = []
  private favorites: FavoriteTransfer[] = []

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
    this.transactionsFile = join(dataDir, 'money-transfer-transactions.json')
    this.summariesFile = join(dataDir, 'money-transfer-summaries.json')
    this.balancesFile = join(dataDir, 'money-transfer-balances.json')
    this.favoritesFile = join(dataDir, 'money-transfer-favorites.json')
  }

  /**
   * Run `fn` as one unit of work: units run one at a time (no interleaving between requests),
   * and when `fn` throws after writing, the data is put back as it was before `fn` and saved.
   * Do not call runInTransaction again inside `fn` (it would wait for itself).
   */
  async runInTransaction<T>(fn: (repo: IMoneyTransferRepository) => Promise<T>): Promise<T> {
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
            console.error('❌ Could not roll back money transfer JSON files:', saveError)
          }
        }
        throw error
      }
    }
    const result = this.lock.then(unit, unit)
    this.lock = result.catch(() => undefined)
    return result
  }

  /**
   * Initialize: Load data from JSON files
   * Called once on server startup
   */
  async init(): Promise<void> {
    try {
      // Load transactions
      try {
        const transContent = await fs.readFile(this.transactionsFile, 'utf-8')
        this.transactions = JSON.parse(transContent) as MoneyTransferTransaction[]
      } catch {
        this.transactions = []
      }

      // Load summaries
      try {
        const summContent = await fs.readFile(this.summariesFile, 'utf-8')
        this.summaries = JSON.parse(summContent) as MoneyTransferDailySummary[]
      } catch {
        this.summaries = []
      }

      // Load balances
      try {
        const balContent = await fs.readFile(this.balancesFile, 'utf-8')
        this.balances = JSON.parse(balContent) as MoneyTransferBalance[]
      } catch {
        this.balances = []
      }

      // Load favorites
      try {
        const favContent = await fs.readFile(this.favoritesFile, 'utf-8')
        this.favorites = JSON.parse(favContent) as FavoriteTransfer[]
      } catch {
        this.favorites = []
      }

      console.log(`✅ Loaded ${this.transactions.length} transactions from JSON`)
      console.log(`✅ Loaded ${this.summaries.length} summaries from JSON`)
      console.log(`✅ Loaded ${this.balances.length} balance records from JSON`)
      console.log(`✅ Loaded ${this.favorites.length} favorites from JSON`)
    } catch (error) {
      console.log('📝 No data files found, starting with empty data')
      this.transactions = []
      this.summaries = []
      this.balances = []
      await this.ensureDataDir()
    }
  }

  /**
   * Ensure data directory exists
   */
  private async ensureDataDir(): Promise<void> {
    try {
      await fs.mkdir(this.dataDir, { recursive: true })
    } catch (error) {
      console.error('Failed to create data directory:', error)
    }
  }

  /**
   * Save all data to JSON files
   * Called after every write operation
   */
  private async save(): Promise<void> {
    this.saveCount++
    try {
      await this.ensureDataDir()

      // Save transactions
      const transJson = JSON.stringify(this.transactions, null, 2)
      await fs.writeFile(this.transactionsFile, transJson, 'utf-8')

      // Save summaries
      const summJson = JSON.stringify(this.summaries, null, 2)
      await fs.writeFile(this.summariesFile, summJson, 'utf-8')

      // Save balances
      const balJson = JSON.stringify(this.balances, null, 2)
      await fs.writeFile(this.balancesFile, balJson, 'utf-8')

      // Save favorites
      const favJson = JSON.stringify(this.favorites, null, 2)
      await fs.writeFile(this.favoritesFile, favJson, 'utf-8')

      console.log(`✅ Saved ${this.transactions.length} transactions to JSON`)
    } catch (error) {
      console.error('❌ Failed to save to JSON:', error)
      throw new Error('Failed to save money transfer data')
    }
  }

  /**
   * READ: Get single transaction by ID
   */
  async getTransaction(id: string): Promise<MoneyTransferTransaction> {
    const transaction = this.transactions.find(t => t.id === id)
    if (!transaction) {
      throw new Error(`Transaction with ID ${id} not found`)
    }
    return transaction
  }

  /**
   * READ: Get transactions for a specific date
   */
  async getTransactionsByDate(date: string): Promise<MoneyTransferTransaction[]> {
    return this.transactions.filter(t => t.date === date)
  }

  /**
   * READ: Get transactions by date range
   */
  async getTransactionsByDateRange(
    startDate: string,
    endDate: string
  ): Promise<MoneyTransferTransaction[]> {
    const start = new Date(startDate + 'T00:00:00')
    const end = new Date(endDate + 'T23:59:59')

    return this.transactions.filter(t => {
      const txnDate = new Date(t.date + 'T00:00:00')
      return txnDate >= start && txnDate <= end
    })
  }

  /**
   * READ: Get transactions by status
   */
  async getTransactionsByStatus(status: MoneyTransferTransaction['status']): Promise<MoneyTransferTransaction[]> {
    return this.transactions.filter(t => t.status === status)
  }

  /**
   * READ: Get draft transactions for a date
   */
  async getDraftTransactions(date: string): Promise<MoneyTransferTransaction[]> {
    return this.transactions.filter(t => t.date === date && t.status === 'draft')
  }

  /**
   * WRITE: Add new transaction
   * - Generates unique ID
   * - Sets createdAt timestamp
   * - Saves to JSON file
   */
  async addTransaction(
    transaction: Omit<MoneyTransferTransaction, 'id' | 'createdAt' | 'updatedAt'>
  ): Promise<MoneyTransferTransaction> {
    // Generate unique ID
    const id = newTransactionId()

    // Create new transaction with timestamps (one clock read: createdAt === updatedAt)
    const now = new Date().toISOString()
    const newTransaction: MoneyTransferTransaction = {
      ...transaction,
      id,
      createdAt: now,
      updatedAt: now,
    }

    // Validate
    validateTransaction(newTransaction)

    // Add to in-memory data
    this.transactions.push(newTransaction)

    // Save to file
    await this.save()

    console.log(`✅ Added transaction: ${id}`)
    return newTransaction
  }

  /**
   * WRITE: Update existing transaction
   */
  async updateTransaction(
    id: string,
    updates: Partial<MoneyTransferTransaction>
  ): Promise<MoneyTransferTransaction> {
    const index = this.transactions.findIndex(t => t.id === id)
    if (index === -1) {
      throw new Error(`Transaction with ID ${id} not found`)
    }

    const existing = this.transactions[index]!
    const updated = {
      ...existing,
      ...updates,
      id: existing.id, // Always use original ID
      createdAt: existing.createdAt, // Never update
      updatedAt: new Date().toISOString(),
    } as MoneyTransferTransaction

    // Validate
    validateTransaction(updated)

    // Update in-memory data
    this.transactions[index] = updated

    // Save to file
    await this.save()

    console.log(`✅ Updated transaction: ${id}`)
    return updated
  }

  /**
   * WRITE: Delete transaction
   */
  async deleteTransaction(id: string): Promise<void> {
    const index = this.transactions.findIndex(t => t.id === id)
    if (index === -1) {
      throw new Error(`Transaction with ID ${id} not found`)
    }

    this.transactions.splice(index, 1)
    await this.save()

    console.log(`✅ Deleted transaction: ${id}`)
  }

  /**
   * WRITE: Complete draft transaction
   * Updates transaction status and balance impacts
   */
  async completeDraftTransaction(
    id: string,
    updates: Partial<MoneyTransferTransaction>
  ): Promise<MoneyTransferTransaction> {
    return completeDraftTransactionFlow(this, id, updates)
  }

  /**
   * READ: Get all daily summaries (sorted by date descending)
   */
  async getAllSummaries(): Promise<MoneyTransferDailySummary[]> {
    return [...this.summaries].sort((a, b) => b.date.localeCompare(a.date))
  }

  /**
   * READ: Get daily summary
   */
  async getDailySummary(date: string): Promise<MoneyTransferDailySummary | null> {
    const summary = this.summaries.find(s => s.date === date)
    return summary || null
  }

  /**
   * WRITE: Create daily summary
   */
  async createDailySummary(date: string): Promise<MoneyTransferDailySummary> {
    // Check if already exists
    const existing = this.summaries.find(s => s.date === date)
    if (existing) {
      throw new Error(`Summary for ${date} already exists`)
    }

    const summary = newDailySummary(date)

    this.summaries.push(summary)
    await this.save()

    console.log(`✅ Created summary for ${date}`)
    return summary
  }

  /**
   * WRITE: Update daily summary
   */
  async updateDailySummary(
    date: string,
    updates: Partial<MoneyTransferDailySummary>
  ): Promise<MoneyTransferDailySummary> {
    const index = this.summaries.findIndex(s => s.date === date)
    if (index === -1) {
      throw new Error(`Summary for ${date} not found`)
    }

    const existing = this.summaries[index]!
    const updated = {
      ...existing,
      ...updates,
      id: existing.id,
      date: existing.date,
      updatedAt: new Date().toISOString(),
    } as MoneyTransferDailySummary

    this.summaries[index] = updated
    await this.save()

    console.log(`✅ Updated summary for ${date}`)
    return updated
  }

  /**
   * READ: Get current balance for a date
   */
  async getCurrentBalance(date: string): Promise<MoneyTransferBalance> {
    let balance = this.balances.find(b => b.date === date)

    if (!balance) {
      // Initialize with zero balance if doesn't exist
      balance = await this.initializeBalance(date)
    }

    return balance
  }

  /**
   * WRITE: Initialize balance for a date
   */
  async initializeBalance(date: string): Promise<MoneyTransferBalance> {
    const balance = newBalance(date)

    this.balances.push(balance)
    await this.save()

    console.log(`✅ Initialized balance for ${date}`)
    return balance
  }

  /**
   * WRITE: Update balance
   */
  async updateBalance(
    date: string,
    updates: Partial<MoneyTransferBalance>
  ): Promise<MoneyTransferBalance> {
    const index = this.balances.findIndex(b => b.date === date)
    if (index === -1) {
      throw new Error(`Balance for ${date} not found`)
    }

    const existing = this.balances[index]!
    const updated = {
      ...existing,
      ...updates,
      id: existing.id,
      date: existing.date,
      updatedAt: new Date().toISOString(),
    } as MoneyTransferBalance

    this.balances[index] = updated
    await this.save()

    console.log(`✅ Updated balance for ${date}`)
    return updated
  }

  /**
   * WRITE: Set opening balance for a date
   * Only bankAccount is set; other fields stay at 0
   */
  async setOpeningBalance(
    date: string,
    amount: number,
    source: 'carryover' | 'manual',
    userId?: string
  ): Promise<MoneyTransferBalance> {
    return setOpeningBalanceFlow(this, date, amount, source, userId)
  }

  /**
   * READ: Get the most recent balance record with a date strictly before the given date
   * that was actually initialized (has openingBalanceSource set).
   * Falls back across non-consecutive days (e.g. no record yesterday → takes 2026-02-27).
   */
  async getPreviousDayBalance(date: string): Promise<MoneyTransferBalance | null> {
    const sorted = this.balances
      .filter(b => b.date < date && b.openingBalanceSource != null)
      .sort((a, b) => b.date.localeCompare(a.date))
    return sorted[0] || null
  }

  /**
   * WRITE: Complete Step 1 (Manager transaction recording)
   */
  async completeStep1(
    date: string,
    userId: string,
    userName: string
  ): Promise<MoneyTransferDailySummary> {
    return completeStep1Flow(this, date, userId, userName)
  }

  /**
   * WRITE: Complete Step 2 (Manager cash verification)
   */
  async completeStep2(
    date: string,
    step2Data: MoneyTransferDailySummary['step2']
  ): Promise<MoneyTransferDailySummary> {
    return completeStep2Flow(this, date, step2Data)
  }

  /**
   * WRITE: Send the day back to Manager (Auditor or Owner, FLOW 2 — same as BP)
   * - keeps Step 1 and the transactions
   * - clears Step 2, the audit and the owner decision so the day goes
   *   Manager (re-confirm Step 1 + recount) → Auditor → Owner again
   * - stores the reason in correctionNotes and who/what it came from
   */
  async requestCorrection(
    date: string,
    data: { notes: string; requestedBy: string }
  ): Promise<MoneyTransferDailySummary> {
    return requestCorrectionFlow(this, date, data)
  }

  /**
   * READ: Get transaction count for a date
   */
  async getTransactionCount(date: string): Promise<number> {
    return this.transactions.filter(t => t.date === date).length
  }

  /**
   * READ: Get transaction count by status
   */
  async getTransactionCountByStatus(date: string, status: string): Promise<number> {
    return this.transactions.filter(t => t.date === date && t.status === status).length
  }

  // ─── Favorites ───────────────────────────────────────────────────────────────

  /**
   * READ: Get all favorites
   */
  async getFavorites(): Promise<FavoriteTransfer[]> {
    return [...this.favorites].sort((a, b) => a.tab - b.tab || a.order - b.order)
  }

  /**
   * READ: Get favorites for a specific tab
   */
  async getFavoritesByTab(tab: 1 | 2 | 3 | 4 | 5): Promise<FavoriteTransfer[]> {
    return this.favorites
      .filter(f => f.tab === tab)
      .sort((a, b) => a.order - b.order)
  }

  /**
   * WRITE: Add new favorite
   */
  async addFavorite(
    data: Omit<FavoriteTransfer, 'id' | 'createdAt'>
  ): Promise<FavoriteTransfer> {
    const tabItems = this.favorites.filter(f => f.tab === data.tab)
    if (tabItems.length >= 10) {
      throw new Error(`Tab #${data.tab} is full (max 10 favorites)`)
    }

    const newFav: FavoriteTransfer = {
      ...data,
      id: newFavoriteId(),
      createdAt: new Date().toISOString(),
    }
    this.favorites.push(newFav)
    await this.save()
    return newFav
  }

  /**
   * WRITE: Update existing favorite
   */
  async updateFavorite(id: string, data: Partial<Omit<FavoriteTransfer, 'id' | 'createdAt'>>): Promise<FavoriteTransfer> {
    const idx = this.favorites.findIndex(f => f.id === id)
    if (idx === -1) throw new Error(`Favorite ${id} not found`)
    const existing = this.favorites[idx]!
    this.favorites[idx] = { ...existing, ...data }
    await this.save()
    return this.favorites[idx]!
  }

  /**
   * WRITE: Delete a favorite
   */
  async deleteFavorite(id: string): Promise<void> {
    const idx = this.favorites.findIndex(f => f.id === id)
    if (idx === -1) throw new Error(`Favorite ${id} not found`)
    this.favorites.splice(idx, 1)
    await this.save()
  }

  // ─────────────────────────────────────────────────────────────────────────────

}

/**
 * Export singleton instance
 * Used throughout the application
 */
export const moneyTransferJsonRepository = new MoneyTransferJsonRepository()
