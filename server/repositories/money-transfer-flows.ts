/**
 * Money Transfer logic shared by the JSON and Firestore repositories.
 *
 * Each flow is written against the repository's own primitives (getDailySummary,
 * updateDailySummary, …), so both implementations run exactly the same rules.
 * The Firestore repository runs each flow inside one Firestore transaction.
 */
import type {
  IMoneyTransferRepository,
  MoneyTransferBalance,
  MoneyTransferDailySummary,
  MoneyTransferTransaction,
} from '~/types/repositories'

type Repo = IMoneyTransferRepository

/** Throws when a transaction is missing a required field */
export function validateTransaction(transaction: MoneyTransferTransaction): void {
  if (!transaction.date) throw new Error('Date is required')
  if (!transaction.datetime) throw new Error('DateTime is required')
  if (!transaction.transactionType)
    throw new Error('Transaction type is required (transfer, withdrawal, owner_deposit)')
  if (transaction.amount < 0) throw new Error('Amount cannot be negative')
  if ((transaction.commission || 0) < 0) throw new Error('Commission cannot be negative')
  if (!transaction.balanceImpact) throw new Error('Balance impact snapshot is required')
  if (!transaction.recordedBy) throw new Error('Recorded by user ID is required')
  if (!transaction.recordedByName) throw new Error('Recorded by user name is required')
}

export function newTransactionId(): string {
  return `mts-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`
}

export function newFavoriteId(): string {
  return `fav-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`
}

export function newDailySummary(date: string): MoneyTransferDailySummary {
  const now = new Date().toISOString()
  return {
    id: `mtsum-${date}`,
    date,
    step1: {
      status: 'in_progress',
      totalTransactions: 0,
      completedTransactions: 0,
      draftTransactions: 0,
      totalAmount: 0,
      totalCommission: 0,
    },
    workflowStatus: 'step1_in_progress',
    createdAt: now,
    updatedAt: now,
  }
}

export function newBalance(date: string): MoneyTransferBalance {
  return {
    id: `mtbal-${date}`,
    date,
    bankAccount: 0,
    transferCash: 0,
    serviceFeeTransfer: 0,
    serviceFeeCash: 0,
    history: [],
    updatedAt: new Date().toISOString(),
  }
}

/** Draft → completed (only drafts) */
export async function completeDraftTransactionFlow(
  repo: Repo,
  id: string,
  updates: Partial<MoneyTransferTransaction>,
): Promise<MoneyTransferTransaction> {
  const transaction = await repo.getTransaction(id)
  if (transaction.status !== 'draft') {
    throw new Error('Only draft transactions can be completed')
  }
  return repo.updateTransaction(id, {
    ...updates,
    status: 'completed',
    completedAt: new Date().toISOString(),
  })
}

/** Only bankAccount is set; the other fields keep their values (0 on a new day) */
export async function setOpeningBalanceFlow(
  repo: Repo,
  date: string,
  amount: number,
  source: 'carryover' | 'manual',
  userId?: string,
): Promise<MoneyTransferBalance> {
  await repo.getCurrentBalance(date) // creates the day's balance when missing
  return repo.updateBalance(date, {
    bankAccount: Number(amount),
    openingBalance: Number(amount),
    openingBalanceSetAt: new Date().toISOString(),
    openingBalanceSource: source,
    openingBalanceSetBy: userId,
  })
}

/** Step 1 (Manager recording) completed */
export async function completeStep1Flow(
  repo: Repo,
  date: string,
  userId: string,
  userName: string,
): Promise<MoneyTransferDailySummary> {
  let summary = await repo.getDailySummary(date)
  if (!summary) {
    summary = await repo.createDailySummary(date)
  }

  const transactions = await repo.getTransactionsByDate(date)
  const completed = transactions.filter(t => t.status === 'completed')

  return repo.updateDailySummary(date, {
    step1: {
      ...summary.step1,
      status: 'completed',
      completedAt: new Date().toISOString(),
      completedBy: userId,
      completedByName: userName,
      totalTransactions: transactions.length,
      completedTransactions: completed.length,
      draftTransactions: transactions.filter(t => t.status === 'draft').length,
      totalAmount: completed.reduce((sum, t) => sum + t.amount, 0),
      totalCommission: completed.reduce((sum, t) => sum + (t.commission || 0), 0),
    },
    workflowStatus: 'step1_completed',
  })
}

/** Step 2 (Manager cash count) completed */
export async function completeStep2Flow(
  repo: Repo,
  date: string,
  step2Data: MoneyTransferDailySummary['step2'],
): Promise<MoneyTransferDailySummary> {
  const summary = await repo.getDailySummary(date)
  if (!summary) {
    throw new Error(`Summary for ${date} not found`)
  }

  return repo.updateDailySummary(date, {
    step2: {
      status: 'completed',
      completedAt: step2Data?.completedAt,
      completedBy: step2Data?.completedBy,
      completedByName: step2Data?.completedByName,
      expectedCash: step2Data?.expectedCash ?? { transferWithdrawal: 0, serviceFee: 0, total: 0 },
      actualCash: step2Data?.actualCash ?? { transferWithdrawal: 0, serviceFee: 0, total: 0 },
      differences: step2Data?.differences ?? { transferWithdrawal: 0, serviceFee: 0, total: 0 },
      verificationNotes: step2Data?.verificationNotes,
      hasDiscrepancies: step2Data?.hasDiscrepancies ?? false,
    },
    workflowStatus: 'step2_completed',
  })
}

/**
 * Send the day back to Manager (Auditor or Owner, FLOW 2 — same as BP)
 * - keeps Step 1 and the transactions
 * - clears Step 2, the audit and the owner decision (an `undefined` update removes the field
 *   in both implementations) so the day goes Manager → Auditor → Owner again
 * - stores the reason in correctionNotes and the status it was sent back from
 */
export async function requestCorrectionFlow(
  repo: Repo,
  date: string,
  data: { notes: string; requestedBy: string },
): Promise<MoneyTransferDailySummary> {
  const summary = await repo.getDailySummary(date)
  if (!summary) {
    throw new Error(`Summary for ${date} not found`)
  }

  return repo.updateDailySummary(date, {
    workflowStatus: 'needs_correction',
    needsCorrectionFrom: summary.workflowStatus,
    correctionNotes: data.notes,
    correctionRequestedAt: new Date().toISOString(),
    correctionRequestedBy: data.requestedBy,
    step2: undefined,
    auditorVerification: undefined,
    ownerApproval: undefined,
  })
}
