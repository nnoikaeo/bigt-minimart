// @vitest-environment node
/**
 * Contract tests: the Money Transfer repository behaves the same on JSON and Firestore
 * (docs/DEVELOPMENT/PRODUCTION_LAUNCH_PLAN.md, PR 2).
 *
 * - JSON runs on every `npm test` (files in a temp folder).
 * - Firestore runs only when the emulator is up: `npm run test:emulator`.
 */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import type {
  FavoriteTransfer,
  IMoneyTransferRepository,
  MoneyTransferBalance,
  MoneyTransferDailySummary,
  MoneyTransferTransaction,
} from '~/types/repositories'
import { MoneyTransferJsonRepository } from '~/server/repositories/money-transfer-json.repository'
import {
  MoneyTransferFirestoreRepository,
  seedMoneyTransfer,
  type MoneyTransferSeedData,
} from '~/server/repositories/money-transfer-firestore.repository'

// =========================================================================
// Fixtures
// =========================================================================

const D1 = '2026-03-10'
const D2 = '2026-03-11'
const D3 = '2026-03-13'

const IMPACT = {
  bankAccountBefore: 0, bankAccountAfter: 0, transferCashBefore: 0, transferCashAfter: 0,
  serviceFeeBeforeCash: 0, serviceFeeAfterCash: 0, serviceFeeBeforeTransfer: 0, serviceFeeAfterTransfer: 0,
}

function txn(id: string, date: string, status: MoneyTransferTransaction['status'], amount: number, createdAt: string, extra: Partial<MoneyTransferTransaction> = {}): MoneyTransferTransaction {
  return {
    id, date, datetime: `${date}T09:00:00.000Z`, transactionType: 'transfer', channel: 'bank',
    amount, commission: 20, commissionType: 'cash', status,
    recordedBy: 'u-manager', recordedByName: 'ผู้จัดการ', balanceImpact: { ...IMPACT },
    createdAt, updatedAt: createdAt, ...extra,
  } as MoneyTransferTransaction
}

const TRANSACTIONS: MoneyTransferTransaction[] = [
  txn('mts-a', D1, 'completed', 1000, '2026-03-10T09:00:00.000Z'),
  txn('mts-b', D1, 'draft', 500, '2026-03-10T10:00:00.000Z', { draftReason: 'รอธนาคาร' } as any),
  txn('mts-c', D1, 'on_hold', 300, '2026-03-10T11:00:00.000Z'),
  txn('mts-d', D2, 'completed', 2000, '2026-03-11T09:00:00.000Z'),
  txn('mts-e', D3, 'cancelled', 50, '2026-03-13T09:00:00.000Z'),
]

const SUMMARIES = [
  {
    id: `mtsum-${D1}`, date: D1, workflowStatus: 'audited',
    step1: { status: 'completed', totalTransactions: 3, completedTransactions: 1, draftTransactions: 1, totalAmount: 1000, totalCommission: 20 },
    step2: { status: 'completed', expectedCash: { transferWithdrawal: 1000, serviceFee: 20, total: 1020 }, actualCash: { transferWithdrawal: 1000, serviceFee: 20, total: 1020 }, differences: { transferWithdrawal: 0, serviceFee: 0, total: 0 }, hasDiscrepancies: false },
    auditorVerification: { status: 'completed', transactionsVerified: 1, transactionsWithIssues: 0, bankStatementVerified: true, bankBalanceMatches: true, auditNotes: '', auditResult: 'no_issues' },
    createdAt: '2026-03-10T08:00:00.000Z', updatedAt: '2026-03-10T18:00:00.000Z',
  },
  {
    id: `mtsum-${D2}`, date: D2, workflowStatus: 'step1_in_progress',
    step1: { status: 'in_progress', totalTransactions: 1, completedTransactions: 1, draftTransactions: 0, totalAmount: 2000, totalCommission: 20 },
    createdAt: '2026-03-11T08:00:00.000Z', updatedAt: '2026-03-11T08:00:00.000Z',
  },
] as unknown as MoneyTransferDailySummary[]

function bal(date: string, bankAccount: number, opening: boolean): MoneyTransferBalance {
  return {
    id: `mtbal-${date}`, date, bankAccount, transferCash: 0, serviceFeeTransfer: 0, serviceFeeCash: 0, history: [],
    updatedAt: `${date}T08:00:00.000Z`,
    ...(opening ? { openingBalance: bankAccount, openingBalanceSetAt: `${date}T08:00:00.000Z`, openingBalanceSource: 'manual', openingBalanceSetBy: 'u-manager' } : {}),
  } as MoneyTransferBalance
}

// D2 has a balance row but no opening balance → getPreviousDayBalance(D3) skips it
const BALANCES = [bal(D1, 10000, true), bal(D2, 0, false)]

function fav(id: string, tab: number, order: number): FavoriteTransfer {
  return { id, tab, order, name: `fav ${id}`, channel: 'bank', identifier: '123', createdAt: '2026-03-01T00:00:00.000Z' } as unknown as FavoriteTransfer
}

const FAVORITES = [fav('fav-2', 2, 1), fav('fav-1b', 1, 2), fav('fav-1a', 1, 1)]

const FIXTURE: MoneyTransferSeedData = {
  transactions: TRANSACTIONS,
  summaries: SUMMARIES,
  balances: BALANCES,
  favorites: FAVORITES,
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))
const ids = (list: { id: string }[]) => list.map(t => t.id).sort()

function newTxnInput(date: string, extra: Partial<MoneyTransferTransaction> = {}) {
  const { id: _id, createdAt: _c, updatedAt: _u, ...input } = txn('x', date, 'draft', 700, '')
  return { ...input, ...extra }
}

// =========================================================================
// Backends
// =========================================================================

interface Backend {
  name: string
  enabled: boolean
  setup(data: MoneyTransferSeedData): Promise<IMoneyTransferRepository>
  teardown(): Promise<void>
  close(): Promise<void>
}

function jsonBackend(): Backend {
  let dir = ''
  return {
    name: 'JSON',
    enabled: true,
    async setup(data) {
      dir = await mkdtemp(join(tmpdir(), 'bigt-mt-contract-'))
      const write = (file: string, content: unknown) =>
        writeFile(join(dir, `money-transfer-${file}.json`), JSON.stringify(content, null, 2), 'utf-8')
      await write('transactions', data.transactions)
      await write('summaries', data.summaries)
      await write('balances', data.balances)
      await write('favorites', data.favorites)
      const repo = new MoneyTransferJsonRepository(dir)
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
        app = initializeApp({ projectId: PROJECT_ID }, `mt-contract-${Date.now()}`)
        db = getFirestore(app)
      }
      await clear()
      await seedMoneyTransfer(db, data)
      return new MoneyTransferFirestoreRepository(db)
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
  describe.skipIf(!backend.enabled)(`Money Transfer contract — ${backend.name}`, () => {
    let repo: IMoneyTransferRepository

    beforeEach(async () => {
      vi.spyOn(console, 'log').mockImplementation(() => {})
      repo = await backend.setup(clone(FIXTURE))
    })
    afterEach(async () => {
      await backend.teardown()
      vi.restoreAllMocks()
    })
    afterAll(() => backend.close())

    describe('transactions', () => {
      it('gets one by id, or throws', async () => {
        expect(await repo.getTransaction('mts-a')).toEqual(TRANSACTIONS[0])
        await expect(repo.getTransaction('nope')).rejects.toThrow('Transaction with ID nope not found')
      })

      it('lists by date (oldest first), date range, status and drafts', async () => {
        expect((await repo.getTransactionsByDate(D1)).map(t => t.id)).toEqual(['mts-a', 'mts-b', 'mts-c'])
        expect(ids(await repo.getTransactionsByDateRange(D1, D2))).toEqual(['mts-a', 'mts-b', 'mts-c', 'mts-d'])
        expect(ids(await repo.getTransactionsByDateRange(D2, D3))).toEqual(['mts-d', 'mts-e'])
        expect(ids(await repo.getTransactionsByStatus('completed'))).toEqual(['mts-a', 'mts-d'])
        expect(ids(await repo.getDraftTransactions(D1))).toEqual(['mts-b'])
        expect(await repo.getTransactionCount(D1)).toBe(3)
        expect(await repo.getTransactionCountByStatus(D1, 'on_hold')).toBe(1)
      })

      it('adds a transaction with id and timestamps', async () => {
        const created = await repo.addTransaction(newTxnInput(D2))
        expect(created.id).toMatch(/^mts-\d+-[a-z0-9]+$/)
        expect(created.createdAt).toBe(created.updatedAt)
        expect(await repo.getTransaction(created.id)).toEqual(created)
        expect(await repo.getTransactionCount(D2)).toBe(2)
      })

      it('rejects an invalid transaction and stores nothing', async () => {
        await expect(repo.addTransaction(newTxnInput(D2, { recordedBy: '' })))
          .rejects.toThrow('Recorded by user ID is required')
        await expect(repo.addTransaction(newTxnInput(D2, { amount: -1 })))
          .rejects.toThrow('Amount cannot be negative')
        expect(await repo.getTransactionCount(D2)).toBe(1)
      })

      it('updates fields, keeps id + createdAt; an undefined value removes the field', async () => {
        const updated = await repo.updateTransaction('mts-b', { amount: 800, draftReason: undefined } as any)
        expect(updated).toMatchObject({ id: 'mts-b', amount: 800, createdAt: TRANSACTIONS[1]!.createdAt })
        expect(updated.updatedAt).not.toBe(TRANSACTIONS[1]!.updatedAt)
        const stored = await repo.getTransaction('mts-b')
        expect(stored).toEqual(clone(updated))
        expect((stored as any).draftReason).toBeUndefined()
      })

      it('validates on update and rejects an unknown id', async () => {
        await expect(repo.updateTransaction('mts-a', { recordedByName: '' })).rejects.toThrow('Recorded by user name is required')
        await expect(repo.updateTransaction('nope', { amount: 1 })).rejects.toThrow('Transaction with ID nope not found')
        expect((await repo.getTransaction('mts-a')).recordedByName).toBe('ผู้จัดการ')
      })

      it('deletes, and rejects an unknown id', async () => {
        await repo.deleteTransaction('mts-b')
        await expect(repo.getTransaction('mts-b')).rejects.toThrow('not found')
        await expect(repo.deleteTransaction('mts-b')).rejects.toThrow('Transaction with ID mts-b not found')
      })

      it('completes a draft only', async () => {
        const done = await repo.completeDraftTransaction('mts-b', { notes: 'โอนแล้ว' })
        expect(done).toMatchObject({ status: 'completed', notes: 'โอนแล้ว' })
        expect(typeof done.completedAt).toBe('string')
        await expect(repo.completeDraftTransaction('mts-a', {})).rejects.toThrow('Only draft transactions can be completed')
      })
    })

    describe('daily summaries', () => {
      it('gets one by date (or null) and lists all, newest first', async () => {
        expect(await repo.getDailySummary(D1)).toEqual(SUMMARIES[0])
        expect(await repo.getDailySummary(D3)).toBeNull()
        expect((await repo.getAllSummaries()).map(s => s.date)).toEqual([D2, D1])
      })

      it('creates a new day once', async () => {
        const created = await repo.createDailySummary(D3)
        expect(created).toMatchObject({ id: `mtsum-${D3}`, date: D3, workflowStatus: 'step1_in_progress', step1: { status: 'in_progress', totalTransactions: 0 } })
        expect(await repo.getDailySummary(D3)).toEqual(created)
        await expect(repo.createDailySummary(D3)).rejects.toThrow(`Summary for ${D3} already exists`)
      })

      it('updates (id and date cannot change), and rejects a missing day', async () => {
        const updated = await repo.updateDailySummary(D2, { workflowStatus: 'step1_completed', id: 'x', date: 'y' } as any)
        expect(updated).toMatchObject({ id: `mtsum-${D2}`, date: D2, workflowStatus: 'step1_completed' })
        expect(await repo.getDailySummary(D2)).toEqual(clone(updated))
        await expect(repo.updateDailySummary(D3, {})).rejects.toThrow(`Summary for ${D3} not found`)
      })
    })

    describe('balances', () => {
      it('getCurrentBalance returns the day, or creates a zero balance', async () => {
        expect(await repo.getCurrentBalance(D1)).toEqual(BALANCES[0])
        const created = await repo.getCurrentBalance(D3)
        expect(created).toMatchObject({ id: `mtbal-${D3}`, date: D3, bankAccount: 0, transferCash: 0, serviceFeeCash: 0, serviceFeeTransfer: 0, history: [] })
        expect(await repo.getCurrentBalance(D3)).toEqual(created)
      })

      it('updates a balance, and rejects a missing day', async () => {
        const updated = await repo.updateBalance(D1, { bankAccount: 9000, transferCash: 1000 })
        expect(updated).toMatchObject({ id: `mtbal-${D1}`, bankAccount: 9000, transferCash: 1000, openingBalance: 10000 })
        expect(await repo.getCurrentBalance(D1)).toEqual(clone(updated))
        await expect(repo.updateBalance(D3, { bankAccount: 1 })).rejects.toThrow(`Balance for ${D3} not found`)
      })

      it('sets the opening balance (creates the day when missing)', async () => {
        const opened = await repo.setOpeningBalance(D3, 5000, 'carryover', 'u-manager')
        expect(opened).toMatchObject({ date: D3, bankAccount: 5000, openingBalance: 5000, openingBalanceSource: 'carryover', openingBalanceSetBy: 'u-manager', transferCash: 0 })
        expect(await repo.getCurrentBalance(D3)).toEqual(clone(opened))
      })

      it('getPreviousDayBalance takes the last day before with an opening balance', async () => {
        expect((await repo.getPreviousDayBalance(D3))?.date).toBe(D1) // D2 has no opening balance
        expect(await repo.getPreviousDayBalance(D1)).toBeNull()
      })
    })

    describe('workflow', () => {
      it('completeStep1 counts the day and sets step1_completed', async () => {
        const s = await repo.completeStep1(D1, 'u-manager', 'ผู้จัดการ')
        expect(s.workflowStatus).toBe('step1_completed')
        expect(s.step1).toMatchObject({ status: 'completed', completedBy: 'u-manager', completedByName: 'ผู้จัดการ', totalTransactions: 3, completedTransactions: 1, draftTransactions: 1, totalAmount: 1000, totalCommission: 20 })
      })

      it('completeStep1 creates the day when missing', async () => {
        const s = await repo.completeStep1(D3, 'u-manager', 'ผู้จัดการ')
        expect(s).toMatchObject({ date: D3, workflowStatus: 'step1_completed', step1: { totalTransactions: 1, completedTransactions: 0 } })
      })

      it('completeStep2 needs the day', async () => {
        const step2 = { status: 'completed', expectedCash: { transferWithdrawal: 1, serviceFee: 0, total: 1 }, actualCash: { transferWithdrawal: 1, serviceFee: 0, total: 1 }, differences: { transferWithdrawal: 0, serviceFee: 0, total: 0 }, hasDiscrepancies: false } as any
        const s = await repo.completeStep2(D2, step2)
        expect(s.workflowStatus).toBe('step2_completed')
        expect(s.step2).toMatchObject({ status: 'completed', hasDiscrepancies: false })
        await expect(repo.completeStep2(D3, step2)).rejects.toThrow(`Summary for ${D3} not found`)
      })

      it('requestCorrection keeps Step 1, removes Step 2 / audit / decision, stores the reason', async () => {
        const s = await repo.requestCorrection(D1, { notes: 'นับใหม่', requestedBy: 'u-owner' })
        expect(s).toMatchObject({ workflowStatus: 'needs_correction', needsCorrectionFrom: 'audited', correctionNotes: 'นับใหม่', correctionRequestedBy: 'u-owner' })
        const stored = (await repo.getDailySummary(D1))!
        expect(stored.step1).toEqual(SUMMARIES[0]!.step1)
        expect(stored.step2).toBeUndefined()
        expect(stored.auditorVerification).toBeUndefined()
        expect(stored.ownerApproval).toBeUndefined()
        await expect(repo.requestCorrection(D3, { notes: '', requestedBy: 'x' })).rejects.toThrow(`Summary for ${D3} not found`)
      })
    })

    describe('favorites', () => {
      it('lists by tab then order; by tab', async () => {
        expect((await repo.getFavorites()).map(f => f.id)).toEqual(['fav-1a', 'fav-1b', 'fav-2'])
        expect((await repo.getFavoritesByTab(1)).map(f => f.id)).toEqual(['fav-1a', 'fav-1b'])
        expect(await repo.getFavoritesByTab(5)).toEqual([])
      })

      it('adds up to 10 per tab', async () => {
        for (let i = 0; i < 8; i++) {
          await repo.addFavorite({ tab: 1, order: 10 + i, name: `n${i}`, channel: 'bank', identifier: `${i}` } as any)
        }
        await expect(repo.addFavorite({ tab: 1, order: 99, name: 'full', channel: 'bank', identifier: '9' } as any))
          .rejects.toThrow('Tab #1 is full (max 10 favorites)')
        expect(await repo.getFavoritesByTab(1)).toHaveLength(10)
      })

      it('updates and deletes; unknown id throws', async () => {
        const updated = await repo.updateFavorite('fav-2', { name: 'ใหม่' })
        expect(updated).toMatchObject({ id: 'fav-2', name: 'ใหม่', tab: 2 })
        await repo.deleteFavorite('fav-2')
        expect(await repo.getFavoritesByTab(2)).toEqual([])
        await expect(repo.updateFavorite('fav-2', {})).rejects.toThrow('Favorite fav-2 not found')
        await expect(repo.deleteFavorite('fav-2')).rejects.toThrow('Favorite fav-2 not found')
      })
    })

    describe('runInTransaction', () => {
      it('reads inside the unit see its own writes', async () => {
        const seen = await repo.runInTransaction(async (tx) => {
          const created = await tx.addTransaction(newTxnInput(D2))
          await tx.deleteTransaction('mts-d')
          const list = await tx.getTransactionsByDate(D2)
          await tx.updateBalance(D2, { bankAccount: 123 })
          return { created: created.id, list: list.map(t => t.id), bank: (await tx.getCurrentBalance(D2)).bankAccount }
        })
        expect(seen.list).toEqual([seen.created])
        expect(seen.bank).toBe(123)
        expect((await repo.getTransactionsByDate(D2)).map(t => t.id)).toEqual([seen.created])
      })

      it('an error rolls back every write in the unit', async () => {
        await expect(repo.runInTransaction(async (tx) => {
          await tx.addTransaction(newTxnInput(D1))
          await tx.updateBalance(D1, { bankAccount: 1 })
          await tx.requestCorrection(D1, { notes: 'x', requestedBy: 'u' })
          throw new Error('stop')
        })).rejects.toThrow('stop')

        expect(await repo.getTransactionCount(D1)).toBe(3)
        expect((await repo.getCurrentBalance(D1)).bankAccount).toBe(10000)
        expect(await repo.getDailySummary(D1)).toEqual(SUMMARIES[0])
      })

      it('concurrent read-then-write units do not lose updates', async () => {
        await Promise.all(Array.from({ length: 5 }, () => repo.runInTransaction(async (tx) => {
          const b = await tx.getCurrentBalance(D1)
          await tx.updateBalance(D1, { bankAccount: b.bankAccount + 100 })
        })))
        expect((await repo.getCurrentBalance(D1)).bankAccount).toBe(10500)
      })
    })

    describe('real data (public/data)', () => {
      it('round-trips the money-transfer files', async () => {
        const read = async (name: string) =>
          JSON.parse(await readFile(join(process.cwd(), 'public', 'data', `money-transfer-${name}.json`), 'utf-8'))
        const real: MoneyTransferSeedData = {
          transactions: await read('transactions'),
          summaries: await read('summaries'),
          balances: await read('balances'),
          favorites: await read('favorites'),
        }
        await backend.teardown()
        repo = await backend.setup(clone(real))

        const bySorted = <T extends { date: string }>(list: T[]) => [...list].sort((a, b) => b.date.localeCompare(a.date))
        expect(await repo.getAllSummaries()).toEqual(bySorted(real.summaries))
        for (const date of new Set(real.transactions.map(t => t.date))) {
          const expected = real.transactions.filter(t => t.date === date)
          expect(ids(await repo.getTransactionsByDate(date))).toEqual(ids(expected))
        }
        for (const b of real.balances) {
          expect(await repo.getCurrentBalance(b.date)).toEqual(b)
        }
        expect(ids(await repo.getFavorites())).toEqual(ids(real.favorites))
      })
    })
  })
}
