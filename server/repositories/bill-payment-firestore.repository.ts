/**
 * Firestore implementation of IBillPaymentRepository (firebase-admin — DATA_BACKEND=firestore).
 *
 * Collections (document id in braces) — documents have the same shape as the JSON files:
 * - bpTransactions/{id}     BillPaymentTransaction
 * - bpSummaries/{date}      BillPaymentDailySummary
 * - bpBalances/{date}       BillPaymentBalance
 * - bpFavorites/{id}        BillPaymentFavorite
 *
 * Every call runs inside a Firestore transaction through FirestoreUnitOfWork. A route wraps its
 * body in runInTransaction, so its reads and writes (transaction + balance + summary) commit
 * together, and Firestore retries the body when another request changed what it read.
 * Adding, updating or deleting a transaction recalculates the day's balance in the same unit.
 * The workflow rules come from bill-payment-flows.ts, which the JSON repository uses too.
 *
 * Queries use one field each (no composite index needed); sorting happens in memory.
 */
import type { Firestore } from 'firebase-admin/firestore'
import type {
  BillPaymentApprovalInput,
  BillPaymentAuditInput,
  BillPaymentBalance,
  BillPaymentDailySummary,
  BillPaymentFavorite,
  BillPaymentTransaction,
  IBillPaymentRepository,
} from '~/types/bill-payment'
import { resolveFirestore, type FirestoreSource } from './firestore-source'
import { runUnitOfWork, toPlainData, type FirestoreUnitOfWork } from './firestore-unit-of-work'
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

export const BILL_PAYMENT_COLLECTIONS = {
  transactions: 'bpTransactions',
  summaries: 'bpSummaries',
  balances: 'bpBalances',
  favorites: 'bpFavorites',
} as const

const C = BILL_PAYMENT_COLLECTIONS

/** Same order as the JSON file (records are appended in `timestamp` order) */
function byTimestamp(a: BillPaymentTransaction, b: BillPaymentTransaction) {
  return String(a.timestamp ?? '').localeCompare(String(b.timestamp ?? '')) || a.id.localeCompare(b.id)
}

export class BillPaymentFirestoreRepository implements IBillPaymentRepository {
  /** @param uow set only on the repository handed to a runInTransaction callback */
  constructor(private source: FirestoreSource, private uow?: FirestoreUnitOfWork) {}

  /** Run in the current unit of work, or in a new Firestore transaction */
  private async run<T>(fn: (uow: FirestoreUnitOfWork) => Promise<T>): Promise<T> {
    if (this.uow) return fn(this.uow)
    const db: Firestore = await resolveFirestore(this.source)
    return runUnitOfWork(db, fn)
  }

  async runInTransaction<T>(fn: (repo: IBillPaymentRepository) => Promise<T>): Promise<T> {
    return this.run(uow => fn(new BillPaymentFirestoreRepository(this.source, uow)))
  }

  /** Nothing to load — kept for the interface (the JSON repository reads its files here) */
  async init(): Promise<void> {}

  /** Recompute the day's balance from its transactions (pending writes included) */
  private async recalculateBalance(uow: FirestoreUnitOfWork, date: string): Promise<void> {
    const balance = (await uow.get<BillPaymentBalance>(C.balances, date)) ?? newBalance(date)
    const txns = await uow.query<BillPaymentTransaction>(C.transactions, [['date', '==', date]])
    uow.set(C.balances, date, recalculatedBalance(balance, txns))
  }

  // ─── Transactions ────────────────────────────────────────────────────────────

  async getTransaction(id: string): Promise<BillPaymentTransaction> {
    const txn = await this.run(uow => uow.get<BillPaymentTransaction>(C.transactions, id))
    if (!txn) throw new Error(`Transaction ${id} not found`)
    return txn
  }

  async getTransactionsByDate(date: string): Promise<BillPaymentTransaction[]> {
    const list = await this.run(uow => uow.query<BillPaymentTransaction>(C.transactions, [['date', '==', date]]))
    return list.sort(byTimestamp)
  }

  async getTransactionsByDateRange(startDate: string, endDate: string): Promise<BillPaymentTransaction[]> {
    const list = await this.run(uow => uow.query<BillPaymentTransaction>(C.transactions, [
      ['date', '>=', startDate],
      ['date', '<=', endDate],
    ]))
    return list.sort(byTimestamp)
  }

  async addTransaction(data: Omit<BillPaymentTransaction, 'id'>): Promise<BillPaymentTransaction> {
    const newTxn: BillPaymentTransaction = { ...data, id: newTransactionId() }
    await this.run(async (uow) => {
      uow.set(C.transactions, newTxn.id, newTxn)
      await this.recalculateBalance(uow, newTxn.date)
    })
    return toPlainData(newTxn)
  }

  async updateTransaction(id: string, updates: Partial<BillPaymentTransaction>): Promise<BillPaymentTransaction> {
    return this.run(async (uow) => {
      const existing = await uow.get<BillPaymentTransaction>(C.transactions, id)
      if (!existing) throw new Error(`Transaction ${id} not found`)
      const updated: BillPaymentTransaction = { ...existing, ...updates, id: existing.id }
      // whole document is replaced: fields set to undefined (draftReason, …) are removed
      uow.set(C.transactions, id, updated)
      await this.recalculateBalance(uow, existing.date)
      return toPlainData(updated)
    })
  }

  async deleteTransaction(id: string): Promise<void> {
    await this.run(async (uow) => {
      const existing = await uow.get<BillPaymentTransaction>(C.transactions, id)
      if (!existing) throw new Error(`Transaction ${id} not found`)
      uow.delete(C.transactions, id)
      await this.recalculateBalance(uow, existing.date)
    })
  }

  // ─── Balances ────────────────────────────────────────────────────────────────

  async getCurrentBalance(date: string): Promise<BillPaymentBalance> {
    return this.initializeBalance(date)
  }

  async initializeBalance(date: string): Promise<BillPaymentBalance> {
    return this.run(async (uow) => {
      const existing = await uow.get<BillPaymentBalance>(C.balances, date)
      if (existing) return existing
      const balance = newBalance(date)
      uow.set(C.balances, date, balance)
      return toPlainData(balance)
    })
  }

  async setOpeningBalance(
    date: string,
    amount: number,
    source: 'carryover' | 'manual',
    userId?: string,
  ): Promise<BillPaymentBalance> {
    return this.run(async (uow) => {
      const existing = (await uow.get<BillPaymentBalance>(C.balances, date)) ?? newBalance(date)
      uow.set(C.balances, date, withOpeningBalance(existing, amount, source, userId))
      await this.recalculateBalance(uow, date)
      return (await uow.get<BillPaymentBalance>(C.balances, date))!
    })
  }

  async getPreviousDayBalance(date: string): Promise<BillPaymentBalance | null> {
    const list = await this.run(uow => uow.query<BillPaymentBalance>(C.balances, [['date', '<', date]]))
    return list
      .filter(b => b.openingBalanceSource != null)
      .sort((a, b) => b.date.localeCompare(a.date))[0] ?? null
  }

  // ─── Daily summaries ─────────────────────────────────────────────────────────

  async getAllSummaries(): Promise<BillPaymentDailySummary[]> {
    const list = await this.run(uow => uow.query<BillPaymentDailySummary>(C.summaries))
    return list.sort((a, b) => b.date.localeCompare(a.date))
  }

  async getDailySummary(date: string): Promise<BillPaymentDailySummary | null> {
    return this.run(uow => uow.get<BillPaymentDailySummary>(C.summaries, date))
  }

  async createDailySummary(date: string): Promise<BillPaymentDailySummary> {
    return this.run(async (uow) => {
      const existing = await uow.get<BillPaymentDailySummary>(C.summaries, date)
      if (existing) return existing
      const summary = newDailySummary(date)
      uow.set(C.summaries, date, summary)
      return toPlainData(summary)
    })
  }

  async updateDailySummary(date: string, updates: Partial<BillPaymentDailySummary>): Promise<BillPaymentDailySummary> {
    return this.run(async (uow) => {
      const existing = await uow.get<BillPaymentDailySummary>(C.summaries, date)
      if (!existing) throw new Error(`Summary for ${date} not found`)
      const updated: BillPaymentDailySummary = {
        ...existing,
        ...updates,
        id: existing.id,
        date: existing.date,
        createdAt: existing.createdAt,
        updatedAt: new Date().toISOString(),
      }
      // whole document is replaced: fields set to undefined (send-back) are removed
      uow.set(C.summaries, date, updated)
      return toPlainData(updated)
    })
  }

  // ─── Workflow ────────────────────────────────────────────────────────────────

  async completeStep1(date: string, userId: string, userName: string): Promise<BillPaymentDailySummary> {
    return this.runInTransaction(repo => completeStep1Flow(repo, date, userId, userName))
  }

  async completeStep2(date: string, step2Data: Partial<BillPaymentDailySummary>): Promise<BillPaymentDailySummary> {
    return this.runInTransaction(repo => completeStep2Flow(repo, date, step2Data))
  }

  async submitAudit(date: string, auditData: BillPaymentAuditInput): Promise<BillPaymentDailySummary> {
    return this.runInTransaction(repo => submitAuditFlow(repo, date, auditData))
  }

  async submitOwnerApproval(date: string, approvalData: BillPaymentApprovalInput): Promise<BillPaymentDailySummary> {
    return this.runInTransaction(repo => submitOwnerApprovalFlow(repo, date, approvalData))
  }

  // ─── Favorites ───────────────────────────────────────────────────────────────

  async getFavorites(): Promise<BillPaymentFavorite[]> {
    const list = await this.run(uow => uow.query<BillPaymentFavorite>(C.favorites))
    return list.sort((a, b) => a.tab - b.tab || a.order - b.order)
  }

  async getFavoritesByTab(tab: 1 | 2 | 3 | 4 | 5): Promise<BillPaymentFavorite[]> {
    const list = await this.run(uow => uow.query<BillPaymentFavorite>(C.favorites, [['tab', '==', tab]]))
    return list.sort((a, b) => a.order - b.order)
  }

  async addFavorite(data: Omit<BillPaymentFavorite, 'id' | 'createdAt'>): Promise<BillPaymentFavorite> {
    return this.run(async (uow) => {
      const tabItems = await uow.query<BillPaymentFavorite>(C.favorites, [['tab', '==', data.tab]])
      if (tabItems.length >= 10) {
        throw new Error(`Tab #${data.tab} is full (max 10 favorites)`)
      }
      const newFav: BillPaymentFavorite = { ...data, id: newFavoriteId(), createdAt: new Date().toISOString() }
      uow.set(C.favorites, newFav.id, newFav)
      return toPlainData(newFav)
    })
  }

  async updateFavorite(id: string, data: Partial<Omit<BillPaymentFavorite, 'id' | 'createdAt'>>): Promise<BillPaymentFavorite> {
    return this.run(async (uow) => {
      const existing = await uow.get<BillPaymentFavorite>(C.favorites, id)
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

/** The JSON files' content (public/data/bill-payment-*.json) to put into Firestore */
export interface BillPaymentSeedData {
  transactions: BillPaymentTransaction[]
  summaries: BillPaymentDailySummary[]
  balances: BillPaymentBalance[]
  favorites: BillPaymentFavorite[]
}

/**
 * Write Bill Payment data into Firestore (documents overwritten by id / date; idempotent).
 * Used by the contract tests now and by the seed script later (PR 5, `--with-test-data`).
 */
export async function seedBillPayment(db: Firestore, data: BillPaymentSeedData): Promise<void> {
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
