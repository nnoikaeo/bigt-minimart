/**
 * Unit of work over one Firestore transaction (firebase-admin).
 *
 * Firestore transactions need every read before the first write. Our routes read, write, then
 * read again (e.g. add a transaction, then count the day's transactions for the summary).
 * This class keeps writes in memory until flush(): reads see the pending writes (by id and in
 * queries), and flush() sends all writes to the transaction at the end. Firestore then commits
 * them together, or retries the whole function when another request changed a document it read.
 *
 * Documents are plain JSON (ISO date strings, no Timestamps). Data is normalised with a JSON
 * round trip on write, so `undefined` fields are dropped exactly like the JSON repositories do.
 */
import type { DocumentData, Firestore, Query, Transaction } from 'firebase-admin/firestore'

export type FilterOp = '==' | '<' | '<=' | '>' | '>='
export type Filter = readonly [field: string, op: FilterOp, value: string | number | boolean]

/** Same data as JSON.stringify would keep (drops undefined, copies deeply) */
export function toPlainData<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function matches(data: DocumentData, filters: readonly Filter[]): boolean {
  return filters.every(([field, op, value]) => {
    const actual = data[field]
    if (actual === undefined || actual === null) return false
    switch (op) {
      case '==': return actual === value
      case '<': return actual < value
      case '<=': return actual <= value
      case '>': return actual > value
      case '>=': return actual >= value
    }
  })
}

export class FirestoreUnitOfWork {
  /** "collection/id" → data, or null when missing / deleted */
  private cache = new Map<string, DocumentData | null>()
  /** keys written in this unit, in write order */
  private dirty = new Set<string>()

  constructor(private db: Firestore, private tx: Transaction) {}

  private key(collection: string, id: string) {
    return `${collection}/${id}`
  }

  async get<T>(collection: string, id: string): Promise<T | null> {
    const k = this.key(collection, id)
    if (!this.cache.has(k)) {
      const snap = await this.tx.get(this.db.collection(collection).doc(id))
      this.cache.set(k, snap.exists ? (snap.data() as DocumentData) : null)
    }
    const data = this.cache.get(k)
    return data ? toPlainData(data as T) : null
  }

  /** Documents of `collection` matching every filter (AND), pending writes included; no order */
  async query<T>(collection: string, filters: readonly Filter[] = []): Promise<T[]> {
    let q: Query = this.db.collection(collection)
    for (const [field, op, value] of filters) q = q.where(field, op, value)
    const snap = await this.tx.get(q)

    const byId = new Map<string, DocumentData>()
    for (const doc of snap.docs) {
      const k = this.key(collection, doc.id)
      if (this.dirty.has(k)) continue // pending write wins
      if (!this.cache.has(k)) this.cache.set(k, doc.data())
      byId.set(doc.id, doc.data())
    }
    const prefix = `${collection}/`
    for (const k of this.dirty) {
      if (!k.startsWith(prefix)) continue
      const data = this.cache.get(k)
      if (data && matches(data, filters)) byId.set(k.slice(prefix.length), data)
    }
    return [...byId.values()].map(d => toPlainData(d as T))
  }

  set<T extends object>(collection: string, id: string, data: T): void {
    const k = this.key(collection, id)
    this.cache.set(k, toPlainData(data) as DocumentData)
    this.dirty.add(k)
  }

  delete(collection: string, id: string): void {
    const k = this.key(collection, id)
    this.cache.set(k, null)
    this.dirty.add(k)
  }

  /** Send the pending writes to the transaction (call once, after the last read) */
  flush(): void {
    for (const k of this.dirty) {
      const slash = k.indexOf('/')
      const ref = this.db.collection(k.slice(0, slash)).doc(k.slice(slash + 1))
      const data = this.cache.get(k)
      if (data) this.tx.set(ref, data)
      else this.tx.delete(ref)
    }
    this.dirty.clear()
  }
}

/** Run `fn` in a Firestore transaction through a unit of work */
export function runUnitOfWork<T>(db: Firestore, fn: (uow: FirestoreUnitOfWork) => Promise<T>): Promise<T> {
  return db.runTransaction(async (tx) => {
    const uow = new FirestoreUnitOfWork(db, tx)
    const result = await fn(uow)
    uow.flush()
    return result
  })
}
