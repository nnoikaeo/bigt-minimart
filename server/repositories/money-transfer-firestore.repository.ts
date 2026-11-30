/**
 * Firestore implementation of IMoneyTransferRepository (firebase-admin — DATA_BACKEND=firestore).
 *
 * Collections (document id in braces) — documents have the same shape as the JSON files:
 * - mtTransactions/{id}     MoneyTransferTransaction
 * - mtSummaries/{date}      MoneyTransferDailySummary
 * - mtBalances/{date}       MoneyTransferBalance
 * - mtFavorites/{id}        FavoriteTransfer
 *
 * Every call runs inside a Firestore transaction through FirestoreUnitOfWork. A route wraps its
 * body in runInTransaction, so its reads and writes (transaction + balance + summary) commit
 * together, and Firestore retries the body when another request changed what it read.
 * The workflow rules come from money-transfer-flows.ts, which the JSON repository uses too.
 *
 * Queries use one field each (no composite index needed); sorting happens in memory.
 */
import type { Firestore } from 'firebase-admin/firestore'
import type {
  FavoriteTransfer,
  IMoneyTransferRepository,
  MoneyTransferBalance,
  MoneyTransferDailySummary,
  MoneyTransferTransaction,
} from '~/types/repositories'
import { resolveFirestore, type FirestoreSource } from './firestore-source'
import { runUnitOfWork, toPlainData, type FirestoreUnitOfWork } from './firestore-unit-of-work'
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

export const MONEY_TRANSFER_COLLECTIONS = {
  transactions: 'mtTransactions',
  summaries: 'mtSummaries',
  balances: 'mtBalances',
  favorites: 'mtFavorites',
} as const

const C = MONEY_TRANSFER_COLLECTIONS

/** Oldest first, like the JSON file (records are appended) */
function byCreatedAt(a: MoneyTransferTransaction, b: MoneyTransferTransaction) {
  return String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')) || a.id.localeCompare(b.id)
}

export class MoneyTransferFirestoreRepository implements IMoneyTransferRepository {
  /** @param uow set only on the repository handed to a runInTransaction callback */
  constructor(private source: FirestoreSource, private uow?: FirestoreUnitOfWork) {}

  /** Run in the current unit of work, or in a new Firestore transaction */
  private async run<T>(fn: (uow: FirestoreUnitOfWork) => Promise<T>): Promise<T> {
    if (this.uow) return fn(this.uow)
    const db: Firestore = await resolveFirestore(this.source)
    return runUnitOfWork(db, fn)
  }

  async runInTransaction<T>(fn: (repo: IMoneyTransferRepository) => Promise<T>): Promise<T> {
    return this.run(uow => fn(new MoneyTransferFirestoreRepository(this.source, uow)))
  }

  /** Nothing to load — kept for the interface (the JSON repository reads its files here) */
  async init(): Promise<void> {}

  // ─── Transactions ────────────────────────────────────────────────────────────

  async getTransaction(id: string): Promise<MoneyTransferTransaction> {
    const transaction = await this.run(uow => uow.get<MoneyTransferTransaction>(C.transactions, id))
    if (!transaction) throw new Error(`Transaction with ID ${id} not found`)
    return transaction
  }

  async getTransactionsByDate(date: string): Promise<MoneyTransferTransaction[]> {
    const list = await this.run(uow => uow.query<MoneyTransferTransaction>(C.transactions, [['date', '==', date]]))
    return list.sort(byCreatedAt)
  }

  async getTransactionsByDateRange(startDate: string, endDate: string): Promise<MoneyTransferTransaction[]> {
    const list = await this.run(uow => uow.query<MoneyTransferTransaction>(C.transactions, [
      ['date', '>=', startDate],
      ['date', '<=', endDate],
    ]))
    return list.sort(byCreatedAt)
  }

  async getTransactionsByStatus(status: MoneyTransferTransaction['status']): Promise<MoneyTransferTransaction[]> {
    const list = await this.run(uow => uow.query<MoneyTransferTransaction>(C.transactions, [['status', '==', status]]))
    return list.sort(byCreatedAt)
  }

  async getDraftTransactions(date: string): Promise<MoneyTransferTransaction[]> {
    return (await this.getTransactionsByDate(date)).filter(t => t.status === 'draft')
  }

  async addTransaction(
    transaction: Omit<MoneyTransferTransaction, 'id' | 'createdAt' | 'updatedAt'>,
  ): Promise<MoneyTransferTransaction> {
    const now = new Date().toISOString()
    const newTransaction: MoneyTransferTransaction = {
      ...transaction,
      id: newTransactionId(),
      createdAt: now,
      updatedAt: now,
    }
    validateTransaction(newTransaction)
    await this.run(async uow => uow.set(C.transactions, newTransaction.id, newTransaction))
    return toPlainData(newTransaction)
  }

  async updateTransaction(id: string, updates: Partial<MoneyTransferTransaction>): Promise<MoneyTransferTransaction> {
    return this.run(async (uow) => {
      const existing = await uow.get<MoneyTransferTransaction>(C.transactions, id)
      if (!existing) throw new Error(`Transaction with ID ${id} not found`)
      const updated = {
        ...existing,
        ...updates,
        id: existing.id,
        createdAt: existing.createdAt,
        updatedAt: new Date().toISOString(),
      } as MoneyTransferTransaction
      validateTransaction(updated)
      uow.set(C.transactions, id, updated)
      return toPlainData(updated)
    })
  }

  async deleteTransaction(id: string): Promise<void> {
    await this.run(async (uow) => {
      if (!(await uow.get(C.transactions, id))) throw new Error(`Transaction with ID ${id} not found`)
      uow.delete(C.transactions, id)
    })
  }

  async completeDraftTransaction(id: string, updates: Partial<MoneyTransferTransaction>): Promise<MoneyTransferTransaction> {
    return this.runInTransaction(repo => completeDraftTransactionFlow(repo, id, updates))
  }

  // ─── Daily summaries ─────────────────────────────────────────────────────────

  async getAllSummaries(): Promise<MoneyTransferDailySummary[]> {
    const list = await this.run(uow => uow.query<MoneyTransferDailySummary>(C.summaries))
    return list.sort((a, b) => b.date.localeCompare(a.date))
  }

  async getDailySummary(date: string): Promise<MoneyTransferDailySummary | null> {
    return this.run(uow => uow.get<MoneyTransferDailySummary>(C.summaries, date))
  }

  async createDailySummary(date: string): Promise<MoneyTransferDailySummary> {
    return this.run(async (uow) => {
      if (await uow.get(C.summaries, date)) throw new Error(`Summary for ${date} already exists`)
      const summary = newDailySummary(date)
      uow.set(C.summaries, date, summary)
      return summary
    })
  }

  async updateDailySummary(date: string, updates: Partial<MoneyTransferDailySummary>): Promise<MoneyTransferDailySummary> {
    return this.run(async (uow) => {
      const existing = await uow.get<MoneyTransferDailySummary>(C.summaries, date)
      if (!existing) throw new Error(`Summary for ${date} not found`)
      const updated = {
        ...existing,
        ...updates,
        id: existing.id,
        date: existing.date,
        updatedAt: new Date().toISOString(),
      } as MoneyTransferDailySummary
      // whole document is replaced: fields set to undefined (send-back) are removed
      uow.set(C.summaries, date, updated)
      return toPlainData(updated)
    })
  }

  // ─── Balances ────────────────────────────────────────────────────────────────

  async getCurrentBalance(date: string): Promise<MoneyTransferBalance> {
    return this.run(async (uow) => {
      const existing = await uow.get<MoneyTransferBalance>(C.balances, date)
      if (existing) return existing
      const balance = newBalance(date)
      uow.set(C.balances, date, balance)
      return balance
    })
  }

  async initializeBalance(date: string): Promise<MoneyTransferBalance> {
    const balance = newBalance(date)
    await this.run(async uow => uow.set(C.balances, date, balance))
    return balance
  }

  async updateBalance(date: string, updates: Partial<MoneyTransferBalance>): Promise<MoneyTransferBalance> {
    return this.run(async (uow) => {
      const existing = await uow.get<MoneyTransferBalance>(C.balances, date)
      if (!existing) throw new Error(`Balance for ${date} not found`)
      const updated = {
        ...existing,
        ...updates,
        id: existing.id,
        date: existing.date,
        updatedAt: new Date().toISOString(),
      } as MoneyTransferBalance
      uow.set(C.balances, date, updated)
      return toPlainData(updated)
    })
  }

  async setOpeningBalance(
    date: string,
    amount: number,
    source: 'carryover' | 'manual',
    userId?: string,
  ): Promise<MoneyTransferBalance> {
    return this.runInTransaction(repo => setOpeningBalanceFlow(repo, date, amount, source, userId))
  }

  async getPreviousDayBalance(date: string): Promise<MoneyTransferBalance | null> {
    const list = await this.run(uow => uow.query<MoneyTransferBalance>(C.balances, [['date', '<', date]]))
    return list
      .filter(b => b.openingBalanceSource != null)
      .sort((a, b) => b.date.localeCompare(a.date))[0] ?? null
  }

  // ─── Workflow ────────────────────────────────────────────────────────────────

  async completeStep1(date: string, userId: string, userName: string): Promise<MoneyTransferDailySummary> {
    return this.runInTransaction(repo => completeStep1Flow(repo, date, userId, userName))
  }

  async completeStep2(date: string, step2Data: MoneyTransferDailySummary['step2']): Promise<MoneyTransferDailySummary> {
    return this.runInTransaction(repo => completeStep2Flow(repo, date, step2Data))
  }

  async requestCorrection(date: string, data: { notes: string; requestedBy: string }): Promise<MoneyTransferDailySummary> {
    return this.runInTransaction(repo => requestCorrectionFlow(repo, date, data))
  }

  // ─── Statistics ──────────────────────────────────────────────────────────────

  async getTransactionCount(date: string): Promise<number> {
    return (await this.getTransactionsByDate(date)).length
  }

  async getTransactionCountByStatus(date: string, status: string): Promise<number> {
    return (await this.getTransactionsByDate(date)).filter(t => t.status === status).length
  }

  // ─── Favorites ───────────────────────────────────────────────────────────────

  async getFavorites(): Promise<FavoriteTransfer[]> {
    const list = await this.run(uow => uow.query<FavoriteTransfer>(C.favorites))
    return list.sort((a, b) => a.tab - b.tab || a.order - b.order)
  }

  async getFavoritesByTab(tab: 1 | 2 | 3 | 4 | 5): Promise<FavoriteTransfer[]> {
    const list = await this.run(uow => uow.query<FavoriteTransfer>(C.favorites, [['tab', '==', tab]]))
    return list.sort((a, b) => a.order - b.order)
  }

  async addFavorite(data: Omit<FavoriteTransfer, 'id' | 'createdAt'>): Promise<FavoriteTransfer> {
    return this.run(async (uow) => {
      const tabItems = await uow.query<FavoriteTransfer>(C.favorites, [['tab', '==', data.tab]])
      if (tabItems.length >= 10) {
        throw new Error(`Tab #${data.tab} is full (max 10 favorites)`)
      }
      const newFav: FavoriteTransfer = { ...data, id: newFavoriteId(), createdAt: new Date().toISOString() }
      uow.set(C.favorites, newFav.id, newFav)
      return toPlainData(newFav)
    })
  }

  async updateFavorite(id: string, data: Partial<Omit<FavoriteTransfer, 'id' | 'createdAt'>>): Promise<FavoriteTransfer> {
    return this.run(async (uow) => {
      const existing = await uow.get<FavoriteTransfer>(C.favorites, id)
      if (!existing) throw new Error(`Favorite ${id} not found`)
      const updated = { ...existing, ...data }
      uow.set(C.favorites, id, updated)
      return toPlainData(updated)
    })
  }

  async deleteFavorite(id: string): Promise<void> {
    await this.run(async (uow) => {
      if (!(await uow.get(C.favorites, id))) throw new Error(`Favorite ${id} not found`)
      uow.delete(C.favorites, id)
    })
  }
}

/** The JSON files' content (public/data/money-transfer-*.json) to put into Firestore */
export interface MoneyTransferSeedData {
  transactions: MoneyTransferTransaction[]
  summaries: MoneyTransferDailySummary[]
  balances: MoneyTransferBalance[]
  favorites: FavoriteTransfer[]
}

/**
 * Write Money Transfer data into Firestore (documents overwritten by id / date; idempotent).
 * Used by the contract tests now and by the seed script later (PR 5, `--with-test-data`).
 */
export async function seedMoneyTransfer(db: Firestore, data: MoneyTransferSeedData): Promise<void> {
  const writes: [string, string, object][] = [
    ...data.transactions.map(t => [C.transactions, t.id, t] as [string, string, object]),
    ...data.summaries.map(s => [C.summaries, s.date, s] as [string, string, object]),
    ...data.balances.map(b => [C.balances, b.date, b] as [string, string, object]),
    ...data.favorites.map(f => [C.favorites, f.id, f] as [string, string, object]),
  ]
  // a batch takes at most 500 writes
  for (let i = 0; i < writes.length; i += 400) {
    const batch = db.batch()
    for (const [collection, id, doc] of writes.slice(i, i + 400)) {
      batch.set(db.collection(collection).doc(id), toPlainData(doc))
    }
    await batch.commit()
  }
}
