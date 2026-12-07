import type { UnifiedWorkflowStatus, UnifiedTransactionStatus } from './shared-workflow'

export type BillPaymentWorkflowStatus = UnifiedWorkflowStatus
export type BillPaymentTransactionStatus = UnifiedTransactionStatus

export interface BillPaymentTransaction {
  id: string
  date: string
  timestamp: string
  transactionType: 'bill_payment' | 'owner_deposit'
  billType?: 'utility' | 'telecom' | 'loan' | 'other'
  amount: number
  commission: number
  customerName?: string
  status: BillPaymentTransactionStatus
  /** Reason for draft status, e.g. 'insufficient_balance' */
  draftReason?: string
  /** Human-readable note for the current status (e.g. cancellation reason) */
  statusNote?: string
  /** Whether this transaction affects balances: 'debit' | 'credit' | 'none' */
  balanceImpact?: 'debit' | 'credit' | 'none'
  notes?: string
  recordedBy: string
  recordedAt: string
}

export interface BillPaymentBalanceHistory {
  transactionId: string
  transactionType: string
  amount: number
  commission: number
  bankAccountBefore: number
  bankAccountAfter: number
  billPaymentCashBefore: number
  billPaymentCashAfter: number
  serviceFeeCashBefore: number
  serviceFeeCashAfter: number
  recordedAt: string
}

export interface BillPaymentBalance {
  id: string
  date: string
  bankAccount: number
  billPaymentCash: number
  serviceFeeCash: number
  openingBalance?: number
  openingBalanceSetAt?: string
  openingBalanceSource?: 'manual' | 'carryover'
  openingBalanceSetBy?: string
  history: BillPaymentBalanceHistory[]
  updatedAt: string
}

export interface BillPaymentDailySummary {
  id: string
  date: string
  workflowStatus: BillPaymentWorkflowStatus

  step1CompletedAt?: string
  step1CompletedBy?: string
  step1CompletedByName?: string
  step1TotalTransactions?: number
  step1SuccessTransactions?: number
  step1FailedTransactions?: number
  step1TotalAmount?: number
  step1TotalCommission?: number

  step2CompletedAt?: string
  step2CompletedBy?: string
  step2CompletedByName?: string
  step2ExpectedBillPaymentCash?: number
  step2ActualBillPaymentCash?: number
  step2ExpectedServiceFeeCash?: number
  step2ActualServiceFeeCash?: number
  step2HasDiscrepancies?: boolean
  step2VerificationNotes?: string

  auditedAt?: string
  auditedBy?: string
  auditedByName?: string
  auditBankStatementAmount?: number
  auditBankBalanceMatches?: boolean
  /** Auditor's cash count for bill payment receipts */
  auditorActualBillPaymentCash?: number
  /** Auditor's cash count for service fees */
  auditorActualServiceFeeCash?: number
  /** Expected closing balance used for bank statement comparison */
  auditExpectedClosingBalance?: number
  /** Diff: bankStatementAmount − expectedClosingBalance */
  auditBankStatementVsClosingDiff?: number
  /** Whether bank statement matches expected closing balance */
  auditBankStatementVsClosingMatches?: boolean
  /** Per-transaction issue flags: { [txnId]: true } */
  auditTxnIssueStatus?: Record<string, true>
  auditFindings?: string
  auditTransactionsVerified?: number
  auditTransactionsWithIssues?: number

  approvedAt?: string
  approvedBy?: string
  approvedByName?: string
  approvalNotes?: string

  needsCorrectionFrom?: BillPaymentWorkflowStatus
  correctionNotes?: string
  correctionRequestedAt?: string
  correctionRequestedBy?: string

  createdAt: string
  updatedAt: string
}

/**
 * Bill Payment Favorite
 * Stored per tab (1–5), up to 10 per tab
 */
export interface BillPaymentFavorite {
  id: string
  tab: 1 | 2 | 3 | 4 | 5
  order: number
  label: string
  customerName?: string
  billType?: 'utility' | 'telecom' | 'loan' | 'other'
  defaultAmount?: number
  defaultCommission?: number
  createdAt: string
}

/** Auditor's submission (POST /api/bill-payment/summaries/[date]/audit) */
export interface BillPaymentAuditInput {
  outcome: 'audited' | 'audited_with_issues' | 'needs_correction'
  auditedBy?: string
  auditedByName?: string
  auditBankStatementAmount?: number
  auditBankBalanceMatches?: boolean
  auditorActualBillPaymentCash?: number
  auditorActualServiceFeeCash?: number
  auditExpectedClosingBalance?: number
  auditBankStatementVsClosingDiff?: number
  auditBankStatementVsClosingMatches?: boolean
  auditTxnIssueStatus?: Record<string, true>
  auditFindings?: string
  auditTransactionsVerified?: number
  auditTransactionsWithIssues?: number
  correctionNotes?: string
}

/** Owner's decision (POST /api/bill-payment/summaries/[date]/approve) */
export interface BillPaymentApprovalInput {
  decision: 'approved' | 'approved_with_notes' | 'needs_correction'
  approvalNotes?: string
  approvedBy?: string
  approvedByName?: string
}

/**
 * Bill Payment repository (server/repositories) — JSON and Firestore implement it.
 * Adding, updating or deleting a transaction and setting the opening balance recalculate
 * the day's balance (opening balance + completed transactions).
 */
export interface IBillPaymentRepository {
  init(): Promise<void>

  /**
   * Run several calls as one unit of work (all or nothing). Write routes that read and then
   * write wrap their body in it. JSON: one unit at a time + rollback on error;
   * Firestore: one Firestore transaction. Do not nest.
   */
  runInTransaction<T>(fn: (repo: IBillPaymentRepository) => Promise<T>): Promise<T>

  // Transactions
  getTransaction(id: string): Promise<BillPaymentTransaction>
  getTransactionsByDate(date: string): Promise<BillPaymentTransaction[]>
  getTransactionsByDateRange(startDate: string, endDate: string): Promise<BillPaymentTransaction[]>
  addTransaction(data: Omit<BillPaymentTransaction, 'id'>): Promise<BillPaymentTransaction>
  updateTransaction(id: string, updates: Partial<BillPaymentTransaction>): Promise<BillPaymentTransaction>
  deleteTransaction(id: string): Promise<void>

  // Balances
  getCurrentBalance(date: string): Promise<BillPaymentBalance>
  initializeBalance(date: string): Promise<BillPaymentBalance>
  setOpeningBalance(date: string, amount: number, source: 'carryover' | 'manual', userId?: string): Promise<BillPaymentBalance>
  getPreviousDayBalance(date: string): Promise<BillPaymentBalance | null>

  // Daily summaries
  getAllSummaries(): Promise<BillPaymentDailySummary[]>
  getDailySummary(date: string): Promise<BillPaymentDailySummary | null>
  /** Returns the existing summary when the day already has one */
  createDailySummary(date: string): Promise<BillPaymentDailySummary>
  updateDailySummary(date: string, updates: Partial<BillPaymentDailySummary>): Promise<BillPaymentDailySummary>

  // Workflow
  completeStep1(date: string, userId: string, userName: string): Promise<BillPaymentDailySummary>
  completeStep2(date: string, step2Data: Partial<BillPaymentDailySummary>): Promise<BillPaymentDailySummary>
  /** outcome `needs_correction` sends the day back to Manager (keeps Step 1, clears Step 2 + audit) */
  submitAudit(date: string, auditData: BillPaymentAuditInput): Promise<BillPaymentDailySummary>
  /** decision `needs_correction` sends the day back to Manager (keeps Step 1, clears Step 2 / audit / approval) */
  submitOwnerApproval(date: string, approvalData: BillPaymentApprovalInput): Promise<BillPaymentDailySummary>

  // Favorites
  getFavorites(): Promise<BillPaymentFavorite[]>
  getFavoritesByTab(tab: 1 | 2 | 3 | 4 | 5): Promise<BillPaymentFavorite[]>
  addFavorite(data: Omit<BillPaymentFavorite, 'id' | 'createdAt'>): Promise<BillPaymentFavorite>
  updateFavorite(id: string, data: Partial<Omit<BillPaymentFavorite, 'id' | 'createdAt'>>): Promise<BillPaymentFavorite>
  deleteFavorite(id: string): Promise<void>
}
