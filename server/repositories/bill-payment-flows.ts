/**
 * Bill Payment logic shared by the JSON and Firestore repositories.
 *
 * The workflow flows are written against the repository's own primitives (getDailySummary,
 * updateDailySummary, …), so both implementations run exactly the same rules.
 * The Firestore repository runs each flow inside one Firestore transaction.
 */
import type {
  BillPaymentApprovalInput,
  BillPaymentAuditInput,
  BillPaymentBalance,
  BillPaymentDailySummary,
  BillPaymentTransaction,
  IBillPaymentRepository,
} from '~/types/bill-payment'

type Repo = IBillPaymentRepository

export function newTransactionId(): string {
  return `bptxn-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`
}

export function newFavoriteId(): string {
  return `bpfav-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`
}

export function newDailySummary(date: string): BillPaymentDailySummary {
  const now = new Date().toISOString()
  return {
    id: `bpsum-${date}`,
    date,
    workflowStatus: 'step1_in_progress',
    createdAt: now,
    updatedAt: now,
  }
}

export function newBalance(date: string): BillPaymentBalance {
  return {
    id: `bpbal-${date}`,
    date,
    bankAccount: 0,
    billPaymentCash: 0,
    serviceFeeCash: 0,
    history: [],
    updatedAt: new Date().toISOString(),
  }
}

/**
 * The day's balance recomputed from its opening balance + completed transactions
 * (in `timestamp` order):
 * - bill_payment: bankAccount −= amount, billPaymentCash += amount, serviceFeeCash += commission
 * - owner_deposit: bankAccount += amount
 * - draft / on_hold / cancelled: no change
 *
 * @param transactions any transactions; only the day's completed ones count
 */
export function recalculatedBalance(
  balance: BillPaymentBalance,
  transactions: BillPaymentTransaction[],
): BillPaymentBalance {
  let bankAccount = balance.openingBalance ?? 0
  let billPaymentCash = 0
  let serviceFeeCash = 0

  const dayTxns = transactions
    .filter(t => t.date === balance.date && t.status === 'completed')
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp))

  for (const txn of dayTxns) {
    if (txn.transactionType === 'bill_payment') {
      bankAccount -= txn.amount
      billPaymentCash += txn.amount
      serviceFeeCash += txn.commission ?? 0
    } else if (txn.transactionType === 'owner_deposit') {
      bankAccount += txn.amount
    }
  }

  return {
    ...balance,
    bankAccount,
    billPaymentCash,
    serviceFeeCash,
    updatedAt: new Date().toISOString(),
  }
}

/** The balance with a new opening balance (totals are recalculated afterwards) */
export function withOpeningBalance(
  balance: BillPaymentBalance,
  amount: number,
  source: 'carryover' | 'manual',
  userId?: string,
): BillPaymentBalance {
  const now = new Date().toISOString()
  return {
    ...balance,
    openingBalance: Number(amount),
    openingBalanceSetAt: now,
    openingBalanceSource: source,
    openingBalanceSetBy: userId,
    updatedAt: now,
  }
}

/** Fields cleared when a day is sent back to Manager (Step 2 + audit) */
const STEP2_AND_AUDIT_CLEARED: Partial<BillPaymentDailySummary> = {
  step2CompletedAt: undefined,
  step2CompletedBy: undefined,
  step2CompletedByName: undefined,
  step2ExpectedBillPaymentCash: undefined,
  step2ActualBillPaymentCash: undefined,
  step2ExpectedServiceFeeCash: undefined,
  step2ActualServiceFeeCash: undefined,
  step2HasDiscrepancies: undefined,
  step2VerificationNotes: undefined,
  auditedAt: undefined,
  auditedBy: undefined,
  auditedByName: undefined,
  auditFindings: undefined,
}

/** Step 1 (Manager recording) completed */
export async function completeStep1Flow(
  repo: Repo,
  date: string,
  userId: string,
  userName: string,
): Promise<BillPaymentDailySummary> {
  if (!(await repo.getDailySummary(date))) await repo.createDailySummary(date)

  const txns = await repo.getTransactionsByDate(date)
  const completedTxns = txns.filter(t => t.status === 'completed')
  const cancelledTxns = txns.filter(t => t.status === 'cancelled')

  return repo.updateDailySummary(date, {
    workflowStatus: 'step1_completed',
    step1CompletedAt: new Date().toISOString(),
    step1CompletedBy: userId,
    step1CompletedByName: userName,
    step1TotalTransactions: txns.length,
    step1SuccessTransactions: completedTxns.length,
    step1FailedTransactions: cancelledTxns.length,
    step1TotalAmount: completedTxns.reduce((s, t) => s + t.amount, 0),
    step1TotalCommission: completedTxns.reduce((s, t) => s + (t.commission ?? 0), 0),
  })
}

/** Step 2 (Manager cash count) completed */
export async function completeStep2Flow(
  repo: Repo,
  date: string,
  step2Data: Partial<BillPaymentDailySummary>,
): Promise<BillPaymentDailySummary> {
  const summary = await repo.getDailySummary(date)
  if (!summary) throw new Error(`Summary for ${date} not found`)

  const hasDiscrepancies =
    step2Data.step2ActualBillPaymentCash !== step2Data.step2ExpectedBillPaymentCash ||
    step2Data.step2ActualServiceFeeCash !== step2Data.step2ExpectedServiceFeeCash

  return repo.updateDailySummary(date, {
    ...step2Data,
    step2CompletedAt: new Date().toISOString(),
    step2HasDiscrepancies: hasDiscrepancies,
    workflowStatus: hasDiscrepancies ? 'step2_completed_with_notes' : 'step2_completed',
  })
}

/**
 * Auditor's result. `needs_correction` sends the day back to Manager (Approach C):
 * keeps Step 1 + transactions, clears Step 2 and the audit, stores the reason.
 */
export async function submitAuditFlow(
  repo: Repo,
  date: string,
  auditData: BillPaymentAuditInput,
): Promise<BillPaymentDailySummary> {
  const summary = await repo.getDailySummary(date)
  if (!summary) throw new Error(`Summary for ${date} not found`)

  const isCorrection = auditData.outcome === 'needs_correction'

  const updates: Partial<BillPaymentDailySummary> = {
    auditedAt: new Date().toISOString(),
    auditedBy: auditData.auditedBy,
    auditedByName: auditData.auditedByName,
    auditBankStatementAmount: auditData.auditBankStatementAmount,
    auditBankBalanceMatches: auditData.auditBankBalanceMatches,
    auditorActualBillPaymentCash: auditData.auditorActualBillPaymentCash,
    auditorActualServiceFeeCash: auditData.auditorActualServiceFeeCash,
    auditExpectedClosingBalance: auditData.auditExpectedClosingBalance,
    auditBankStatementVsClosingDiff: auditData.auditBankStatementVsClosingDiff,
    auditBankStatementVsClosingMatches: auditData.auditBankStatementVsClosingMatches,
    auditTxnIssueStatus: auditData.auditTxnIssueStatus,
    auditFindings: auditData.auditFindings,
    auditTransactionsVerified: auditData.auditTransactionsVerified,
    auditTransactionsWithIssues: auditData.auditTransactionsWithIssues,
    workflowStatus: isCorrection
      ? 'needs_correction'
      : auditData.outcome === 'audited_with_issues' || (auditData.auditTransactionsWithIssues ?? 0) > 0
        ? 'audited_with_issues'
        : 'audited',
  }

  if (isCorrection) {
    Object.assign(updates, STEP2_AND_AUDIT_CLEARED, {
      needsCorrectionFrom: summary.workflowStatus,
      correctionNotes: auditData.correctionNotes,
      correctionRequestedAt: new Date().toISOString(),
      correctionRequestedBy: auditData.auditedBy,
      // a fresh audit after the correction
      auditorActualBillPaymentCash: undefined,
      auditorActualServiceFeeCash: undefined,
      auditExpectedClosingBalance: undefined,
      auditBankStatementVsClosingDiff: undefined,
      auditBankStatementVsClosingMatches: undefined,
      auditTxnIssueStatus: undefined,
    } satisfies Partial<BillPaymentDailySummary>)
  }

  return repo.updateDailySummary(date, updates)
}

/**
 * Owner's decision. `needs_correction` sends the day back to Manager:
 * keeps Step 1 + transactions, clears Step 2, the audit and the approval, stores the reason.
 */
export async function submitOwnerApprovalFlow(
  repo: Repo,
  date: string,
  approvalData: BillPaymentApprovalInput,
): Promise<BillPaymentDailySummary> {
  const summary = await repo.getDailySummary(date)
  if (!summary) throw new Error(`Summary for ${date} not found`)

  const isCorrection = approvalData.decision === 'needs_correction'
  const workflowStatus = isCorrection
    ? 'needs_correction'
    : approvalData.decision === 'approved_with_notes'
      ? 'approved_with_notes'
      : 'approved'

  const updates: Partial<BillPaymentDailySummary> = {
    approvedAt: new Date().toISOString(),
    approvedBy: approvalData.approvedBy,
    approvedByName: approvalData.approvedByName,
    approvalNotes: approvalData.approvalNotes,
    workflowStatus,
  }

  if (isCorrection) {
    Object.assign(updates, STEP2_AND_AUDIT_CLEARED, {
      needsCorrectionFrom: summary.workflowStatus,
      correctionNotes: approvalData.approvalNotes,
      correctionRequestedAt: new Date().toISOString(),
      correctionRequestedBy: approvalData.approvedBy,
      approvedAt: undefined,
      approvedBy: undefined,
      approvedByName: undefined,
    } satisfies Partial<BillPaymentDailySummary>)
  }

  return repo.updateDailySummary(date, updates)
}
