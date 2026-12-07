import { z } from 'zod'
import { getBillPaymentRepository } from '~/server/utils/repositories'
import { requireServerRole } from '~/server/utils/serverAuth'
import { FINANCE_ROLES, assertDayStatus } from '~/server/utils/financeGuards'

const schema = z.object({
  outcome: z.enum(['audited', 'audited_with_issues', 'needs_correction']),
  auditBankStatementAmount: z.number().nonnegative().optional(),
  auditBankBalanceMatches: z.boolean().optional(),
  /** Auditor's cash count for bill payment receipts */
  auditorActualBillPaymentCash: z.number().nonnegative().optional(),
  /** Auditor's cash count for service fees */
  auditorActualServiceFeeCash: z.number().nonnegative().optional(),
  /** Expected closing balance used for bank statement comparison */
  auditExpectedClosingBalance: z.number().optional(),
  /** Diff: bankStatementAmount − expectedClosingBalance */
  auditBankStatementVsClosingDiff: z.number().optional(),
  /** Whether bank statement matches expected closing balance */
  auditBankStatementVsClosingMatches: z.boolean().optional(),
  /** Per-transaction issue flags: { [txnId]: true } */
  auditTxnIssueStatus: z.record(z.string(), z.literal(true)).optional(),
  auditFindings: z.string().optional(),
  auditTransactionsVerified: z.number().nonnegative().default(0),
  auditTransactionsWithIssues: z.number().nonnegative().default(0),
  correctionNotes: z.string().optional(),
})

/**
 * POST /api/bill-payment/summaries/[date]/audit
 * WF 3.2: Auditor verification
 *
 * outcome = 'needs_correction' implements Approach C:
 *   - clears Step 2 so Manager must re-verify
 *   - preserves Step 1 transaction records
 */
export default defineEventHandler(async (event) => {
  const authUser = await requireServerRole(event, FINANCE_ROLES.auditor)
  try {
    const date = event.context.params?.date
    if (!date) throw createError({ statusCode: 400, message: 'Date required' })

    const body = await readBody(event)
    const validated = schema.parse(body)

    // One unit of work: the day-status check and the audit commit together
    return await getBillPaymentRepository().runInTransaction(async (repo) => {
      const summary = await repo.getDailySummary(date)
      if (!summary) throw createError({ statusCode: 404, message: `No summary for ${date}` })
      assertDayStatus('audit', summary.workflowStatus)
      if (!summary.step2CompletedAt) {
        throw createError({ statusCode: 400, message: 'Step 2 must be completed before audit' })
      }

      const updatedSummary = await repo.submitAudit(date, {
        ...validated,
        auditedBy: authUser.uid,
        auditedByName: authUser.name ?? 'Auditor',
      })

      return { success: true, data: updatedSummary, message: 'Audit submitted.' }
    })
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      throw createError({ statusCode: 400, message: 'Invalid input', data: error.issues })
    }
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: `Failed to submit audit: ${error.message}` })
  }
})
