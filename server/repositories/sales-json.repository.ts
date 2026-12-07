/**
 * JSON implementation of ISalesRepository (DATA_BACKEND=json, the default).
 * File: public/data/daily-sales.json. Rules shared with Firestore: sales-flows.ts.
 */

import { promises as fs } from 'fs'
import { dirname, join } from 'path'
import type { ISalesRepository, DailySalesEntry } from '~/types/repositories'
import { inDateRange, newSale, saleNotFound, updatedSale, type NewDailySalesInput } from './sales-flows'

const copy = <T>(value: T): T => structuredClone(value)

export class SalesJsonRepository implements ISalesRepository {
  private data: DailySalesEntry[] = []
  private dataFile: string

  /** Number of save() calls — runInTransaction uses it to know whether a failed unit wrote the file */
  private saveCount = 0
  /** runInTransaction queue: one unit of work at a time */
  private lock: Promise<unknown> = Promise.resolve()

  /** @param dataDir folder with daily-sales.json (default `public/data`; tests pass a temp folder) */
  constructor(dataDir: string = join(process.cwd(), 'public', 'data')) {
    this.dataFile = join(dataDir, 'daily-sales.json')
  }

  /** Load the file (missing file = no entries) */
  async init(): Promise<void> {
    try {
      const content = await fs.readFile(this.dataFile, 'utf-8')
      this.data = JSON.parse(content) as DailySalesEntry[]
      console.log(`✅ Loaded ${this.data.length} sales records from JSON`)
    } catch {
      console.log('📝 No data file found, starting with empty data')
      this.data = []
    }
  }

  private async save(): Promise<void> {
    this.saveCount++
    try {
      await fs.mkdir(dirname(this.dataFile), { recursive: true })
      await fs.writeFile(this.dataFile, JSON.stringify(this.data, null, 2), 'utf-8')
      console.log(`✅ Saved ${this.data.length} sales records to JSON`)
    } catch (error) {
      console.error('❌ Failed to save to JSON:', error)
      throw new Error('Failed to save sales data')
    }
  }

  /**
   * Run `fn` as one unit of work: units run one at a time (no interleaving between requests),
   * and when `fn` throws after writing, the data is put back as it was before `fn` and saved.
   * Do not call runInTransaction again inside `fn` (it would wait for itself).
   */
  async runInTransaction<T>(fn: (repo: ISalesRepository) => Promise<T>): Promise<T> {
    const unit = async (): Promise<T> => {
      await this.init()
      const before = copy(this.data)
      const savesBefore = this.saveCount
      try {
        return await fn(this)
      } catch (error) {
        this.data = before
        if (this.saveCount !== savesBefore) {
          try {
            await this.save()
          } catch (saveError) {
            console.error('❌ [sales] Could not roll back JSON file:', saveError)
          }
        }
        throw error
      }
    }
    const result = this.lock.then(unit, unit)
    this.lock = result.catch(() => undefined)
    return result
  }

  /** Entries with startDate <= date <= endDate (YYYY-MM-DD), file order */
  async fetch(startDate: string, endDate: string): Promise<DailySalesEntry[]> {
    return copy(this.data.filter(sale => inDateRange(sale, startDate, endDate)))
  }

  async getById(id: string): Promise<DailySalesEntry> {
    const sale = this.data.find(s => s.id === id)
    if (!sale) throw saleNotFound(id)
    return copy(sale)
  }

  /** All entries, file order (a copy — callers may sort it) */
  async getAll(): Promise<DailySalesEntry[]> {
    return copy(this.data)
  }

  async getByStatus(status: 'pending' | 'approved'): Promise<DailySalesEntry[]> {
    return copy(this.data.filter(s => s.status === status))
  }

  async count(): Promise<number> {
    return this.data.length
  }

  /** New id, submittedAt = now; validated */
  async add(sale: NewDailySalesInput): Promise<DailySalesEntry> {
    const entry = newSale(sale)
    this.data.push(entry)
    await this.save()
    console.log(`✅ Added sale: ${entry.id}`)
    return copy(entry)
  }

  /** Merge (id and submittedAt never change); validated; throws when the id is unknown */
  async update(id: string, updates: Partial<DailySalesEntry>): Promise<DailySalesEntry> {
    const index = this.data.findIndex(s => s.id === id)
    const existing = this.data[index]
    if (!existing) throw saleNotFound(id)
    const entry = updatedSale(existing, updates)
    this.data[index] = entry
    await this.save()
    console.log(`✅ Updated sale: ${id}`)
    return copy(entry)
  }

  async delete(id: string): Promise<void> {
    const index = this.data.findIndex(s => s.id === id)
    if (index === -1) throw saleNotFound(id)
    this.data.splice(index, 1)
    await this.save()
    console.log(`✅ Deleted sale: ${id}`)
  }
}

export const salesJsonRepository = new SalesJsonRepository()
