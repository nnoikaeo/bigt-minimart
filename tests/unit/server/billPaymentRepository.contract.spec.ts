// @vitest-environment node
/**
 * Contract tests: the Bill Payment repository behaves the same on JSON and Firestore
 * (docs/DEVELOPMENT/PRODUCTION_LAUNCH_PLAN.md, PR 3).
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
  BillPaymentBalance,
  BillPaymentDailySummary,
  BillPaymentFavorite,
  BillPaymentTransaction,
  IBillPaymentRepository,
} from '~/types/bill-payment'
import { BillPaymentJsonRepository } from '~/server/repositories/bill-payment-json.repository'
import {
  BillPaymentFirestoreRepository,
  seedBillPayment,
  type BillPaymentSeedData,
} from '~/server/repositories/bill-payment-firestore.repository'

// =========================================================================
// Fixtures
// =========================================================================

const D1 = '2026-04-10'
const D2 = '2026-04-11'
const D3 = '2026-04-13'

function txn(
  id: string,
  date: string,
  type: BillPaymentTransaction['transactionType'],
  status: BillPaymentTransaction['status'],
  amount: number,
  commission: number,
  time: string,
  extra: Partial<BillPaymentTransaction> = {},
): BillPaymentTransaction {
  const ts = `${date}T${time}:00.000Z`
  return {
    id, date, timestamp: ts, transactionType: type, amount, commission, status,
    recordedBy: 'u-manager', recordedAt: ts,
    ...(type === 'bill_payment' ? { billType: 'utility', customerName: 'ลูกค้า' } : {}),
    ...extra,
  } as BillPaymentTransaction
}

const TRANSACTIONS: BillPaymentTransaction[] = [
  txn('bp-a', D1, 'bill_payment', 'completed', 1000, 20, '09:00'),
  txn('bp-b', D1, 'bill_payment', 'draft', 500, 10, '10:00', { draftReason: 'รอธนาคาร' }),
  txn('bp-c', D1, 'owner_deposit', 'completed', 3000, 0, '11:00'),
  txn('bp-d', D2, 'bill_payment', 'completed', 2000, 30, '09:00'),
  txn('bp-e', D3, 'bill_payment', 'cancelled', 50, 10, '09:00', { statusNote: 'ลูกค้ายกเลิก' }),
]

const SUMMARIES = [
  {
    id: `bpsum-${D1}`, date: D1, workflowStatus: 'audited',
    step1CompletedAt: '2026-04-10T17:00:00.000Z', step1CompletedBy: 'u-manager', step1CompletedByName: 'ผู้จัดการ',
    step1TotalTransactions: 3, step1SuccessTransactions: 2, step1FailedTransactions: 0, step1TotalAmount: 4000, step1TotalCommission: 20,
    step2CompletedAt: '2026-04-10T18:00:00.000Z', step2CompletedBy: 'u-manager', step2CompletedByName: 'ผู้จัดการ',
    step2ExpectedBillPaymentCash: 1000, step2ActualBillPaymentCash: 1000, step2ExpectedServiceFeeCash: 20, step2ActualServiceFeeCash: 20,
    step2HasDiscrepancies: false, step2VerificationNotes: 'ครบ',
    auditedAt: '2026-04-10T19:00:00.000Z', auditedBy: 'u-auditor', auditedByName: 'ผู้ตรวจ',
    auditBankStatementAmount: 12000, auditBankBalanceMatches: true, auditorActualBillPaymentCash: 1000, auditorActualServiceFeeCash: 20,
    auditExpectedClosingBalance: 12000, auditBankStatementVsClosingDiff: 0, auditBankStatementVsClosingMatches: true,
    auditTxnIssueStatus: {}, auditFindings: '', auditTransactionsVerified: 2, auditTransactionsWithIssues: 0,
    createdAt: '2026-04-10T08:00:00.000Z', updatedAt: '2026-04-10T19:00:00.000Z',
  },
  {
    id: `bpsum-${D2}`, date: D2, workflowStatus: 'step1_in_progress',
    createdAt: '2026-04-11T08:00:00.000Z', updatedAt: '2026-04-11T08:00:00.000Z',
  },
] as unknown as BillPaymentDailySummary[]

// D1: opening 10000 − 1000 (bill) + 3000 (deposit) = 12000. D2: no opening balance (0 − 2000).
const BALANCES: BillPaymentBalance[] = [
  {
    id: `bpbal-${D1}`, date: D1, bankAccount: 12000, billPaymentCash: 1000, serviceFeeCash: 20, history: [],
    openingBalance: 10000, openingBalanceSetAt: '2026-04-10T08:00:00.000Z', openingBalanceSource: 'manual', openingBalanceSetBy: 'u-manager',
    updatedAt: '2026-04-10T11:00:00.000Z',
  },
  {
    id: `bpbal-${D2}`, date: D2, bankAccount: -2000, billPaymentCash: 2000, serviceFeeCash: 30, history: [],
    updatedAt: '2026-04-11T09:00:00.000Z',
  },
]

function fav(id: string, tab: number, order: number): BillPaymentFavorite {
  return { id, tab, order, label: `fav ${id}`, billType: 'utility', createdAt: '2026-04-01T00:00:00.000Z' } as BillPaymentFavorite
}

const FAVORITES = [fav('bpfav-2', 2, 1), fav('bpfav-1b', 1, 2), fav('bpfav-1a', 1, 1)]

const FIXTURE: BillPaymentSeedData = {
  transactions: TRANSACTIONS,
  summaries: SUMMARIES,
  balances: BALANCES,
  favorites: FAVORITES,
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))
const ids = (list: { id: string }[]) => list.map(t => t.id).sort()
const totals = (b: BillPaymentBalance) => ({ bankAccount: b.bankAccount, billPaymentCash: b.billPaymentCash, serviceFeeCash: b.serviceFeeCash })

function newTxnInput(date: string, extra: Partial<BillPaymentTransaction> = {}): Omit<BillPaymentTransaction, 'id'> {
  const { id: _id, ...input } = txn('x', date, 'bill_payment', 'draft', 700, 20, '12:00')
  return { ...input, ...extra }
}

// =========================================================================
// Backends
// =========================================================================

interface Backend {
  name: string
  enabled: boolean
  setup(data: BillPaymentSeedData): Promise<IBillPaymentRepository>
  teardown(): Promise<void>
  close(): Promise<void>
}

function jsonBackend(): Backend {
  let dir = ''
  return {
    name: 'JSON',
    enabled: true,
    async setup(data) {
      dir = await mkdtemp(join(tmpdir(), 'bigt-bp-contract-'))
      const write = (file: string, content: unknown) =>
        writeFile(join(dir, `bill-payment-${file}.json`), JSON.stringify(content, null, 2), 'utf-8')
      await write('transactions', data.transactions)
      await write('summaries', data.summaries)
      await write('balances', data.balances)
      await write('favorites', data.favorites)
      const repo = new BillPaymentJsonRepository(dir)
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
        app = initializeApp({ projectId: PROJECT_ID }, `bp-contract-${Date.now()}`)
        db = getFirestore(app)
      }
      await clear()
      await seedBillPayment(db, data)
      return new BillPaymentFirestoreRepository(db)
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
  describe.skipIf(!backend.enabled)(`Bill Payment contract — ${backend.name}`, () => {
    let repo: IBillPaymentRepository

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
        expect(await repo.getTransaction('bp-a')).toEqual(TRANSACTIONS[0])
        await expect(repo.getTransaction('nope')).rejects.toThrow('Transaction nope not found')
      })

      it('lists by date (timestamp order) and date range', async () => {
        expect((await repo.getTransactionsByDate(D1)).map(t => t.id)).toEqual(['bp-a', 'bp-b', 'bp-c'])
        expect(await repo.getTransactionsByDate('2026-01-01')).toEqual([])
        expect(ids(await repo.getTransactionsByDateRange(D1, D2))).toEqual(['bp-a', 'bp-b', 'bp-c', 'bp-d'])
        expect(ids(await repo.getTransactionsByDateRange(D2, D3))).toEqual(['bp-d', 'bp-e'])
      })

      it('adds a draft: new id, balance unchanged', async () => {
        const created = await repo.addTransaction(newTxnInput(D1))
        expect(created.id).toMatch(/^bptxn-\d+-[a-z0-9]+$/)
        expect(await repo.getTransaction(created.id)).toEqual(clone(created))
        expect((await repo.getTransactionsByDate(D1)).map(t => t.id)).toEqual(['bp-a', 'bp-b', 'bp-c', created.id])
        expect(totals(await repo.getCurrentBalance(D1))).toEqual({ bankAccount: 12000, billPaymentCash: 1000, serviceFeeCash: 20 })
      })

      it('adds a completed owner deposit: balance recalculated (creates the day when missing)', async () => {
        await repo.addTransaction(newTxnInput(D2, { transactionType: 'owner_deposit', status: 'completed', amount: 700, commission: 0 }))
        expect(totals(await repo.getCurrentBalance(D2))).toEqual({ bankAccount: -1300, billPaymentCash: 2000, serviceFeeCash: 30 })

        await repo.addTransaction(newTxnInput(D3, { status: 'completed', amount: 100, commission: 10 }))
        expect(await repo.getCurrentBalance(D3)).toMatchObject({ id: `bpbal-${D3}`, date: D3, bankAccount: -100, billPaymentCash: 100, serviceFeeCash: 10, history: [] })
      })

      it('updates fields, keeps the id, recalculates; an undefined value removes the field', async () => {
        const updated = await repo.updateTransaction('bp-b', { status: 'completed', draftReason: undefined, id: 'x' })
        expect(updated).toMatchObject({ id: 'bp-b', status: 'completed', amount: 500 })
        const stored = await repo.getTransaction('bp-b')
        expect(stored).toEqual(clone(updated))
        expect(stored.draftReason).toBeUndefined()
        // 10000 − 1000 − 500 + 3000
        expect(totals(await repo.getCurrentBalance(D1))).toEqual({ bankAccount: 11500, billPaymentCash: 1500, serviceFeeCash: 30 })
        await expect(repo.updateTransaction('nope', { amount: 1 })).rejects.toThrow('Transaction nope not found')
      })

      it('cancelling a completed transaction takes it out of the balance', async () => {
        await repo.updateTransaction('bp-a', { status: 'cancelled', statusNote: 'ผิดบิล' })
        expect(totals(await repo.getCurrentBalance(D1))).toEqual({ bankAccount: 13000, billPaymentCash: 0, serviceFeeCash: 0 })
      })

      it('deletes and recalculates; rejects an unknown id', async () => {
        await repo.deleteTransaction('bp-c')
        await expect(repo.getTransaction('bp-c')).rejects.toThrow('not found')
        expect(totals(await repo.getCurrentBalance(D1))).toEqual({ bankAccount: 9000, billPaymentCash: 1000, serviceFeeCash: 20 })
        await expect(repo.deleteTransaction('bp-c')).rejects.toThrow('Transaction bp-c not found')
      })
    })

    describe('balances', () => {
      it('getCurrentBalance returns the day, or creates a zero balance', async () => {
        expect(await repo.getCurrentBalance(D1)).toEqual(BALANCES[0])
        const created = await repo.getCurrentBalance(D3)
        expect(created).toMatchObject({ id: `bpbal-${D3}`, date: D3, bankAccount: 0, billPaymentCash: 0, serviceFeeCash: 0, history: [] })
        expect(await repo.getCurrentBalance(D3)).toEqual(clone(created))
      })

      it('initializeBalance keeps an existing day', async () => {
        expect(await repo.initializeBalance(D1)).toEqual(BALANCES[0])
      })

      it('sets the opening balance and recalculates with the completed transactions', async () => {
        const opened = await repo.setOpeningBalance(D2, 5000, 'carryover', 'u-manager')
        expect(opened).toMatchObject({ date: D2, openingBalance: 5000, openingBalanceSource: 'carryover', openingBalanceSetBy: 'u-manager', bankAccount: 3000, billPaymentCash: 2000, serviceFeeCash: 30 })
        expect(await repo.getCurrentBalance(D2)).toEqual(clone(opened))

        const fresh = await repo.setOpeningBalance(D3, 800, 'manual')
        expect(fresh).toMatchObject({ id: `bpbal-${D3}`, bankAccount: 800, billPaymentCash: 0, openingBalanceSource: 'manual' })
      })

      it('getPreviousDayBalance takes the last day before with an opening balance', async () => {
        expect((await repo.getPreviousDayBalance(D3))?.date).toBe(D1) // D2 has no opening balance
        expect(await repo.getPreviousDayBalance(D1)).toBeNull()
      })
    })

    describe('daily summaries', () => {
      it('gets one by date (or null) and lists all, newest first', async () => {
        expect(await repo.getDailySummary(D1)).toEqual(SUMMARIES[0])
        expect(await repo.getDailySummary(D3)).toBeNull()
        expect((await repo.getAllSummaries()).map(s => s.date)).toEqual([D2, D1])
      })

      it('creates a new day; a second call returns the existing day', async () => {
        const created = await repo.createDailySummary(D3)
        expect(created).toMatchObject({ id: `bpsum-${D3}`, date: D3, workflowStatus: 'step1_in_progress' })
        expect(await repo.getDailySummary(D3)).toEqual(clone(created))
        expect(await repo.createDailySummary(D1)).toEqual(SUMMARIES[0])
      })

      it('updates (id, date and createdAt cannot change), and rejects a missing day', async () => {
        const updated = await repo.updateDailySummary(D2, { workflowStatus: 'step1_completed', id: 'x', date: 'y', createdAt: 'z' })
        expect(updated).toMatchObject({ id: `bpsum-${D2}`, date: D2, createdAt: SUMMARIES[1]!.createdAt, workflowStatus: 'step1_completed' })
        expect(await repo.getDailySummary(D2)).toEqual(clone(updated))
        await expect(repo.updateDailySummary(D3, {})).rejects.toThrow(`Summary for ${D3} not found`)
      })
    })

    describe('workflow', () => {
      it('completeStep1 counts the day (creates it when missing)', async () => {
        const s = await repo.completeStep1(D1, 'u-manager', 'ผู้จัดการ')
        expect(s).toMatchObject({
          workflowStatus: 'step1_completed', step1CompletedBy: 'u-manager', step1CompletedByName: 'ผู้จัดการ',
          step1TotalTransactions: 3, step1SuccessTransactions: 2, step1FailedTransactions: 0, step1TotalAmount: 4000, step1TotalCommission: 20,
        })
        const created = await repo.completeStep1(D3, 'u-manager', 'ผู้จัดการ')
        expect(created).toMatchObject({ date: D3, workflowStatus: 'step1_completed', step1TotalTransactions: 1, step1FailedTransactions: 1 })
      })

      it('completeStep2 flags a difference, and needs the day', async () => {
        const s = await repo.completeStep2(D2, { step2ExpectedBillPaymentCash: 2000, step2ActualBillPaymentCash: 1990, step2ExpectedServiceFeeCash: 30, step2ActualServiceFeeCash: 30 })
        expect(s).toMatchObject({ workflowStatus: 'step2_completed_with_notes', step2HasDiscrepancies: true, step2ActualBillPaymentCash: 1990 })
        await expect(repo.completeStep2(D3, {})).rejects.toThrow(`Summary for ${D3} not found`)
      })

      it('submitAudit picks the status from the outcome and flagged transactions', async () => {
        expect((await repo.submitAudit(D1, { outcome: 'audited', auditTransactionsWithIssues: 0, auditedBy: 'u-auditor' })).workflowStatus).toBe('audited')
        expect((await repo.submitAudit(D1, { outcome: 'audited_with_issues', auditTransactionsWithIssues: 0 })).workflowStatus).toBe('audited_with_issues')
        expect((await repo.submitAudit(D1, { outcome: 'audited', auditTransactionsWithIssues: 1 })).workflowStatus).toBe('audited_with_issues')
        await expect(repo.submitAudit(D3, { outcome: 'audited' })).rejects.toThrow(`Summary for ${D3} not found`)
      })

      it('audit send-back keeps Step 1, removes Step 2 + audit, stores the reason', async () => {
        const s = await repo.submitAudit(D1, { outcome: 'needs_correction', correctionNotes: 'นับใหม่', auditedBy: 'u-auditor', auditTransactionsWithIssues: 0 })
        expect(s).toMatchObject({ workflowStatus: 'needs_correction', needsCorrectionFrom: 'audited', correctionNotes: 'นับใหม่', correctionRequestedBy: 'u-auditor' })
        const stored = (await repo.getDailySummary(D1))!
        expect(stored).toEqual(clone(s))
        expect(stored.step1TotalTransactions).toBe(3)
        for (const field of ['step2CompletedAt', 'step2ActualBillPaymentCash', 'step2HasDiscrepancies', 'auditedAt', 'auditedBy', 'auditorActualBillPaymentCash', 'auditTxnIssueStatus'] as const) {
          expect(stored[field], field).toBeUndefined()
        }
        expect(await repo.getTransactionsByDate(D1)).toHaveLength(3)
      })

      it('submitOwnerApproval: approved_with_notes, and send-back clears Step 2 / audit / approval', async () => {
        const approved = await repo.submitOwnerApproval(D1, { decision: 'approved_with_notes', approvalNotes: 'โอเค', approvedBy: 'u-owner', approvedByName: 'เจ้าของ' })
        expect(approved).toMatchObject({ workflowStatus: 'approved_with_notes', approvedBy: 'u-owner', approvalNotes: 'โอเค' })

        const back = await repo.submitOwnerApproval(D1, { decision: 'needs_correction', approvalNotes: 'ตรวจใหม่', approvedBy: 'u-owner' })
        expect(back).toMatchObject({ workflowStatus: 'needs_correction', needsCorrectionFrom: 'approved_with_notes', correctionNotes: 'ตรวจใหม่', correctionRequestedBy: 'u-owner' })
        const stored = (await repo.getDailySummary(D1))!
        expect(stored).toEqual(clone(back))
        for (const field of ['step2CompletedAt', 'auditedAt', 'auditFindings', 'approvedAt', 'approvedBy', 'approvedByName'] as const) {
          expect(stored[field], field).toBeUndefined()
        }
        expect(stored.step1CompletedAt).toBe(SUMMARIES[0]!.step1CompletedAt)
      })
    })

    describe('favorites', () => {
      it('lists by tab then order; by tab', async () => {
        expect((await repo.getFavorites()).map(f => f.id)).toEqual(['bpfav-1a', 'bpfav-1b', 'bpfav-2'])
        expect((await repo.getFavoritesByTab(1)).map(f => f.id)).toEqual(['bpfav-1a', 'bpfav-1b'])
        expect(await repo.getFavoritesByTab(5)).toEqual([])
      })

      it('adds up to 10 per tab', async () => {
        for (let i = 0; i < 8; i++) {
          const created = await repo.addFavorite({ tab: 1, order: 10 + i, label: `n${i}` })
          expect(created.id).toMatch(/^bpfav-\d+-[a-z0-9]+$/)
        }
        await expect(repo.addFavorite({ tab: 1, order: 99, label: 'full' }))
          .rejects.toThrow('Tab #1 is full (max 10 favorites)')
        expect(await repo.getFavoritesByTab(1)).toHaveLength(10)
      })

      it('updates and deletes; unknown id throws', async () => {
        const updated = await repo.updateFavorite('bpfav-2', { label: 'ใหม่' })
        expect(updated).toMatchObject({ id: 'bpfav-2', label: 'ใหม่', tab: 2 })
        await repo.deleteFavorite('bpfav-2')
        expect(await repo.getFavoritesByTab(2)).toEqual([])
        await expect(repo.updateFavorite('bpfav-2', {})).rejects.toThrow('Favorite bpfav-2 not found')
        await expect(repo.deleteFavorite('bpfav-2')).rejects.toThrow('Favorite bpfav-2 not found')
      })
    })

    describe('runInTransaction', () => {
      it('reads inside the unit see its own writes', async () => {
        const seen = await repo.runInTransaction(async (tx) => {
          const created = await tx.addTransaction(newTxnInput(D2, { transactionType: 'owner_deposit', status: 'completed', amount: 500, commission: 0 }))
          await tx.deleteTransaction('bp-d')
          const list = await tx.getTransactionsByDate(D2)
          await tx.updateDailySummary(D2, { workflowStatus: 'step1_completed' })
          return {
            created: created.id,
            list: list.map(t => t.id),
            bank: (await tx.getCurrentBalance(D2)).bankAccount,
            status: (await tx.getDailySummary(D2))?.workflowStatus,
          }
        })
        expect(seen.list).toEqual([seen.created])
        expect(seen.bank).toBe(500)
        expect(seen.status).toBe('step1_completed')
        expect((await repo.getTransactionsByDate(D2)).map(t => t.id)).toEqual([seen.created])
        expect((await repo.getCurrentBalance(D2)).bankAccount).toBe(500)
      })

      it('an error rolls back every write in the unit', async () => {
        await expect(repo.runInTransaction(async (tx) => {
          await tx.addTransaction(newTxnInput(D1, { status: 'completed' }))
          await tx.setOpeningBalance(D1, 1, 'manual')
          await tx.submitAudit(D1, { outcome: 'needs_correction', correctionNotes: 'x' })
          throw new Error('stop')
        })).rejects.toThrow('stop')

        expect(await repo.getTransactionsByDate(D1)).toHaveLength(3)
        expect(await repo.getCurrentBalance(D1)).toEqual(BALANCES[0])
        expect(await repo.getDailySummary(D1)).toEqual(SUMMARIES[0])
      })

      it('concurrent read-then-write units do not lose updates', async () => {
        await Promise.all(Array.from({ length: 5 }, (_, i) => repo.runInTransaction(async (tx) => {
          const count = (await tx.getTransactionsByDate(D3)).length
          await tx.addTransaction(newTxnInput(D3, { notes: `#${count}`, timestamp: `${D3}T10:0${i}:00.000Z` }))
          const s = (await tx.getDailySummary(D3)) ?? (await tx.createDailySummary(D3))
          await tx.updateDailySummary(D3, { step1TotalTransactions: (s.step1TotalTransactions ?? 1) + 1 })
        })))
        expect(await repo.getTransactionsByDate(D3)).toHaveLength(6)
        expect((await repo.getDailySummary(D3))?.step1TotalTransactions).toBe(6)
      })
    })

    describe('real data (public/data)', () => {
      it('round-trips the bill-payment files', async () => {
        const read = async (name: string) =>
          JSON.parse(await readFile(join(process.cwd(), 'public', 'data', `bill-payment-${name}.json`), 'utf-8'))
        const real: BillPaymentSeedData = {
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
          expect((await repo.getTransactionsByDate(date)).map(t => t.id)).toEqual(expected.map(t => t.id))
        }
        for (const b of real.balances) {
          expect(await repo.getCurrentBalance(b.date)).toEqual(b)
        }
        expect(ids(await repo.getFavorites())).toEqual(ids(real.favorites))
      })
    })
  })
}
