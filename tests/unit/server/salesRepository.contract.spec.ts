// @vitest-environment node
/**
 * Contract tests: the Daily Sales repository behaves the same on JSON and Firestore
 * (docs/DEVELOPMENT/PRODUCTION_LAUNCH_PLAN.md, PR 4).
 *
 * - JSON runs on every `npm test` (file in a temp folder).
 * - Firestore runs only when the emulator is up: `npm run test:emulator`.
 */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import type { DailySalesEntry, ISalesRepository } from '~/types/repositories'
import { SalesJsonRepository } from '~/server/repositories/sales-json.repository'
import { SalesFirestoreRepository, seedSales } from '~/server/repositories/sales-firestore.repository'
import type { NewDailySalesInput } from '~/server/repositories/sales-flows'

// =========================================================================
// Fixtures
// =========================================================================

function sale(id: string, date: string, status: DailySalesEntry['status'], submittedAt: string, extra: Partial<DailySalesEntry> = {}): DailySalesEntry {
  return {
    id, date, status, submittedAt,
    cashierId: 'u-cashier', cashierName: 'แคชเชียร์',
    expectedCash: 1000, expectedQR: 500, expectedBank: 0, expectedGovernment: 0,
    posData: { cash: 1000, qr: 500, bank: 0, government: 0 },
    differences: { cashDiff: 0, qrDiff: 0, bankDiff: 0, governmentDiff: 0 },
    cashReconciliation: { expectedAmount: 1500, actualAmount: 1500, difference: 0, notes: '' },
    auditDetails: { cashAuditNotes: '', qrAuditNotes: '', bankAuditNotes: '', governmentAuditNotes: '' },
    total: 1500,
    submittedBy: 'u-cashier',
    updatedAt: submittedAt,
    ...extra,
  }
}

// File order = submittedAt order (the real file is appended that way)
const SALES: DailySalesEntry[] = [
  sale('sales-a', '2026-02-01', 'approved', '2026-02-01T10:00:00.000Z', { approvedAt: '2026-02-02T09:00:00.000Z', approvedBy: 'u-owner' }),
  sale('sales-b', '2026-02-01', 'pending', '2026-02-01T11:00:00.000Z'),
  sale('sales-c', '2026-02-03', 'pending', '2026-02-03T10:00:00.000Z', { auditNotes: 'ตรวจแล้ว' }),
  sale('sales-d', '2026-02-05', 'approved', '2026-02-05T10:00:00.000Z', { approvedAt: '2026-02-06T09:00:00.000Z', approvedBy: 'u-owner' }),
]

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))
const ids = (list: { id: string }[]) => list.map(s => s.id)

function newInput(extra: Partial<NewDailySalesInput> = {}): NewDailySalesInput {
  const { id: _id, submittedAt: _s, updatedAt: _u, ...input } = sale('x', '2026-02-07', 'pending', '')
  return { ...input, ...extra }
}

// =========================================================================
// Backends
// =========================================================================

interface Backend {
  name: string
  enabled: boolean
  setup(data: DailySalesEntry[]): Promise<ISalesRepository>
  teardown(): Promise<void>
  close(): Promise<void>
}

function jsonBackend(): Backend {
  let dir = ''
  return {
    name: 'JSON',
    enabled: true,
    async setup(data) {
      dir = await mkdtemp(join(tmpdir(), 'bigt-sales-contract-'))
      await writeFile(join(dir, 'daily-sales.json'), JSON.stringify(data, null, 2), 'utf-8')
      const repo = new SalesJsonRepository(dir)
      await repo.init()
      return repo
    },
    async teardown() {
      if (dir) await rm(dir, { recursive: true, force: true })
      dir = ''
    },
    async close() {},
  }
}

const EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST
const PROJECT_ID = process.env.GCLOUD_PROJECT || 'demo-bigt-minimart'

function firestoreBackend(): Backend {
  let app: App | null = null
  let db: Firestore | null = null
  const clear = async () => {
    const res = await fetch(
      `http://${EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`,
      { method: 'DELETE' },
    )
    if (!res.ok) throw new Error(`Could not clear the Firestore emulator: ${res.status}`)
  }
  return {
    name: 'Firestore (emulator)',
    enabled: Boolean(EMULATOR_HOST),
    async setup(data) {
      if (!db) {
        app = initializeApp({ projectId: PROJECT_ID }, `sales-contract-${Date.now()}`)
        db = getFirestore(app)
      }
      await clear()
      await seedSales(db, data)
      return new SalesFirestoreRepository(db)
    },
    teardown: clear,
    async close() {
      if (app) await deleteApp(app)
      app = null
      db = null
    },
  }
}

// =========================================================================
// Contract
// =========================================================================

for (const backend of [jsonBackend(), firestoreBackend()]) {
  describe.skipIf(!backend.enabled)(`Daily Sales contract — ${backend.name}`, () => {
    let repo: ISalesRepository

    beforeEach(async () => {
      vi.spyOn(console, 'log').mockImplementation(() => {})
      repo = await backend.setup(clone(SALES))
    })
    afterEach(async () => {
      await backend.teardown()
      vi.restoreAllMocks()
    })
    afterAll(() => backend.close())

    describe('reads', () => {
      it('getAll in file order; count', async () => {
        expect(await repo.getAll()).toEqual(SALES)
        expect(await repo.count()).toBe(4)
      })

      it('getAll returns a copy (sorting it does not change the repository)', async () => {
        const list = await repo.getAll()
        list.reverse()
        list[0]!.cashierName = 'changed'
        expect(ids(await repo.getAll())).toEqual(ids(SALES))
        expect((await repo.getById('sales-d')).cashierName).toBe('แคชเชียร์')
      })

      it('gets one by id, or throws', async () => {
        expect(await repo.getById('sales-c')).toEqual(SALES[2])
        await expect(repo.getById('nope')).rejects.toThrow('Sale with ID nope not found')
      })

      it('fetch by date range (both ends included)', async () => {
        expect(ids(await repo.fetch('2026-02-01', '2026-02-03'))).toEqual(['sales-a', 'sales-b', 'sales-c'])
        expect(ids(await repo.fetch('2026-02-02', '2026-02-04'))).toEqual(['sales-c'])
        expect(await repo.fetch('2026-03-01', '2026-03-31')).toEqual([])
      })

      it('getByStatus', async () => {
        expect(ids(await repo.getByStatus('pending'))).toEqual(['sales-b', 'sales-c'])
        expect(ids(await repo.getByStatus('approved'))).toEqual(['sales-a', 'sales-d'])
      })
    })

    describe('writes', () => {
      it('add: new id, submittedAt = updatedAt = now, not approved; listed last', async () => {
        const before = Date.now()
        const created = await repo.add(newInput({ approvedBy: 'someone' }))
        expect(created.id).toMatch(/^sales-\d+-[a-z0-9]+$/)
        expect(created.submittedAt).toBe(created.updatedAt)
        expect(Date.parse(String(created.submittedAt))).toBeGreaterThanOrEqual(before - 1000)
        expect(created.approvedBy).toBeUndefined()
        expect(await repo.getById(created.id)).toEqual(created)
        expect(ids(await repo.getAll()).at(-1)).toBe(created.id)
      })

      it('add validates the entry', async () => {
        await expect(repo.add(newInput({ cashierId: '' }))).rejects.toThrow('Cashier ID is required')
        await expect(repo.add(newInput({ cashReconciliation: { expectedAmount: 0, actualAmount: -1, difference: -1 } })))
          .rejects.toThrow('Actual cash cannot be negative')
        expect(await repo.count()).toBe(4)
      })

      it('update merges; id and submittedAt never change; undefined keeps the value', async () => {
        const updated = await repo.update('sales-b', {
          id: 'other', submittedAt: '2000-01-01', status: 'approved', approvedBy: 'u-owner', cashierName: undefined,
          posData: { cash: 900, qr: 500, bank: 0, government: 0 }, total: 1400,
        })
        expect(updated).toMatchObject({ id: 'sales-b', submittedAt: SALES[1]!.submittedAt, status: 'approved', approvedBy: 'u-owner', cashierName: 'แคชเชียร์', total: 1400 })
        expect(updated.updatedAt).not.toBe(SALES[1]!.updatedAt)
        expect(await repo.getById('sales-b')).toEqual(updated)
      })

      it('update rejects an unknown id and invalid data', async () => {
        await expect(repo.update('nope', { status: 'approved' })).rejects.toThrow('Sale with ID nope not found')
        await expect(repo.update('sales-b', { posData: { cash: -5000, qr: 0, bank: 0, government: 0 } })).rejects.toThrow('Total sales cannot be negative')
        expect(await repo.getById('sales-b')).toEqual(SALES[1])
      })

      it('delete; unknown id throws', async () => {
        await repo.delete('sales-b')
        expect(ids(await repo.getAll())).toEqual(['sales-a', 'sales-c', 'sales-d'])
        await expect(repo.delete('sales-b')).rejects.toThrow('Sale with ID sales-b not found')
      })
    })

    describe('runInTransaction', () => {
      it('reads inside the unit see its own writes', async () => {
        const seen = await repo.runInTransaction(async (tx) => {
          const created = await tx.add(newInput({ date: '2026-02-01' }))
          await tx.delete('sales-a')
          await tx.update('sales-b', { status: 'approved' })
          return {
            created: created.id,
            day: ids(await tx.fetch('2026-02-01', '2026-02-01')),
            approved: ids(await tx.getByStatus('approved')),
          }
        })
        expect(seen.day).toEqual(['sales-b', seen.created])
        expect(seen.approved).toEqual(['sales-b', 'sales-d'])
        expect(ids(await repo.fetch('2026-02-01', '2026-02-01'))).toEqual(['sales-b', seen.created])
      })

      it('an error rolls back every write in the unit', async () => {
        await expect(repo.runInTransaction(async (tx) => {
          await tx.add(newInput())
          await tx.update('sales-b', { status: 'approved' })
          await tx.delete('sales-c')
          throw new Error('stop')
        })).rejects.toThrow('stop')
        expect(await repo.getAll()).toEqual(SALES)
      })

      it('concurrent approvals: only the first passes the pending check', async () => {
        const approve = (by: string) => repo.runInTransaction(async (tx) => {
          const entry = await tx.getById('sales-b')
          if (entry.status !== 'pending') throw new Error('already approved')
          return tx.update('sales-b', { status: 'approved', approvedBy: by })
        })
        const results = await Promise.allSettled(['o1', 'o2', 'o3', 'o4', 'o5'].map(approve))
        expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1)
        const winner = (results.find(r => r.status === 'fulfilled') as PromiseFulfilledResult<DailySalesEntry>).value
        expect((await repo.getById('sales-b')).approvedBy).toBe(winner.approvedBy)
      })
    })

    describe('real data (public/data)', () => {
      it('round-trips daily-sales.json', async () => {
        const real: DailySalesEntry[] = JSON.parse(await readFile(join(process.cwd(), 'public', 'data', 'daily-sales.json'), 'utf-8'))
        await backend.teardown()
        repo = await backend.setup(clone(real))
        expect(await repo.getAll()).toEqual(real)
        for (const entry of real) expect(await repo.getById(entry.id)).toEqual(entry)
      })
    })
  })
}
