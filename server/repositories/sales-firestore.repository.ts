/**
 * Firestore implementation of ISalesRepository (firebase-admin — DATA_BACKEND=firestore).
 *
 * Collection: dailySales/{id} — DailySalesEntry, same document shape as daily-sales.json
 * (ISO date strings, no Timestamps).
 *
 * Every call runs inside a Firestore transaction through FirestoreUnitOfWork. A route that reads
 * then writes (approve, edit, delete) wraps its body in runInTransaction, so the status check and
 * the write commit together, and Firestore retries the body when another request changed the entry.
 * The rules come from sales-flows.ts, which the JSON repository uses too.
 *
 * Queries use one field each (no composite index needed); lists are in submittedAt order, which
 * is the JSON file order.
 */
import type { Firestore } from 'firebase-admin/firestore'
import type { DailySalesEntry, ISalesRepository } from '~/types/repositories'
import { resolveFirestore, type FirestoreSource } from './firestore-source'
import { runUnitOfWork, toPlainData, type FirestoreUnitOfWork } from './firestore-unit-of-work'
import { bySubmittedAt, newSale, saleNotFound, updatedSale, type NewDailySalesInput } from './sales-flows'

export const SALES_COLLECTION = 'dailySales'

export class SalesFirestoreRepository implements ISalesRepository {
  /** @param uow set only on the repository handed to a runInTransaction callback */
  constructor(private source: FirestoreSource, private uow?: FirestoreUnitOfWork) {}

  /** Run in the current unit of work, or in a new Firestore transaction */
  private async run<T>(fn: (uow: FirestoreUnitOfWork) => Promise<T>): Promise<T> {
    if (this.uow) return fn(this.uow)
    const db: Firestore = await resolveFirestore(this.source)
    return runUnitOfWork(db, fn)
  }

  async runInTransaction<T>(fn: (repo: ISalesRepository) => Promise<T>): Promise<T> {
    return this.run(uow => fn(new SalesFirestoreRepository(this.source, uow)))
  }

  /** Nothing to load — kept for the interface (the JSON repository reads its file here) */
  async init(): Promise<void> {}

  async fetch(startDate: string, endDate: string): Promise<DailySalesEntry[]> {
    const list = await this.run(uow => uow.query<DailySalesEntry>(SALES_COLLECTION, [
      ['date', '>=', startDate],
      ['date', '<=', endDate],
    ]))
    return list.sort(bySubmittedAt)
  }

  async getById(id: string): Promise<DailySalesEntry> {
    const sale = await this.run(uow => uow.get<DailySalesEntry>(SALES_COLLECTION, id))
    if (!sale) throw saleNotFound(id)
    return sale
  }

  async getAll(): Promise<DailySalesEntry[]> {
    const list = await this.run(uow => uow.query<DailySalesEntry>(SALES_COLLECTION))
    return list.sort(bySubmittedAt)
  }

  async getByStatus(status: 'pending' | 'approved'): Promise<DailySalesEntry[]> {
    const list = await this.run(uow => uow.query<DailySalesEntry>(SALES_COLLECTION, [['status', '==', status]]))
    return list.sort(bySubmittedAt)
  }

  async count(): Promise<number> {
    return (await this.getAll()).length
  }

  async add(sale: NewDailySalesInput): Promise<DailySalesEntry> {
    const entry = newSale(sale)
    await this.run(async (uow) => {
      uow.set(SALES_COLLECTION, entry.id, entry)
    })
    return toPlainData(entry)
  }

  async update(id: string, updates: Partial<DailySalesEntry>): Promise<DailySalesEntry> {
    return this.run(async (uow) => {
      const existing = await uow.get<DailySalesEntry>(SALES_COLLECTION, id)
      if (!existing) throw saleNotFound(id)
      const entry = updatedSale(existing, updates)
      // whole document is replaced: a field set to undefined is removed, as in the JSON file
      uow.set(SALES_COLLECTION, id, entry)
      return toPlainData(entry)
    })
  }

  async delete(id: string): Promise<void> {
    await this.run(async (uow) => {
      const existing = await uow.get<DailySalesEntry>(SALES_COLLECTION, id)
      if (!existing) throw saleNotFound(id)
      uow.delete(SALES_COLLECTION, id)
    })
  }
}

/** Write daily-sales.json entries into Firestore (contract tests; PR 5 seed script) */
export async function seedSales(db: Firestore, entries: DailySalesEntry[]): Promise<void> {
  // a batch takes at most 500 writes
  for (let i = 0; i < entries.length; i += 400) {
    const batch = db.batch()
    for (const entry of entries.slice(i, i + 400)) {
      batch.set(db.collection(SALES_COLLECTION).doc(entry.id), toPlainData(entry))
    }
    await batch.commit()
  }
}
