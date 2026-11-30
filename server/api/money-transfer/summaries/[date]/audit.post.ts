import { z } from 'zod'
import { requireServerRole } from '~/server/utils/serverAuth'
import { FINANCE_ROLES, assertDayStatus } from '~/server/utils/financeGuards'
import { getMoneyTransferRepository } from '~/server/utils/repositories'

/**
 * POST /api/money-transfer/summaries/[date]/audit
 *
 * Workflow 2.2: Auditor verification and audit
 * - Auditor reviews all completed transactions
 * - Verifies transactions against bank statement
 * - Identifies any issues or discrepancies
 * - Records audit findings and result
 * - Updates auditorVerification status
 * - Prepares for Workflow 2.3 (Owner approval)
 *
 * Request body:
 * {
 *   transactionsVerified: number,
 *   transactionsWithIssues: number,
 *   bankStatementVerified: boolean,
 *   auditResult: 'no_issues' | 'minor_issues' | 'major_issues',
 *   auditNotes: string,
 *   issuesFound?: string
 * }
 *
 * Response: { success: boolean, data: MoneyTransferDailySummary }
 */

const auditSchema = z.object({
  transactionsVerified: z.number().nonnegative('Transaction count cannot be negative'),
  transactionsWithIssues: z.number().nonnegative('Issues count cannot be negative'),
  bankStatementVerified: z.boolean(),
  bankStatementAmount: z.number().nonnegative().optional(),
  /** Bank Statement equals the expected closing balance (client compares, same as BP) */
  bankBalanceMatches: z.boolean().optional(),
  auditorCash: z.object({
    transferWithdrawal: z.number().nonnegative(),
    serviceFee: z.number().nonnegative(),
    total: z.number().nonnegative(),
  }).optional(),
  auditResult: z.enum(['no_issues', 'minor_issues', 'major_issues', 'rejected']),
  /** Explicit outcome overrides auditResult-derived workflowStatus */
  outcome: z.enum(['audited', 'audited_with_issues', 'needs_correction']).optional(),
  auditNotes: z.string().optional().default(''),
  issuesFound: z.string().optional(),
  txnIssueStatus: z.record(z.string(), z.literal(true)).optional(),
})

export default defineEventHandler(async (event) => {
  const authUser = await requireServerRole(event, FINANCE_ROLES.auditor)
  try {
    // One unit of work: the checks, balance, transaction and summary writes commit together
    return await getMoneyTransferRepository().runInTransaction(async (repo) => {
      // Get date from route params
      const date = event.context.params?.date

      if (!date) {
        throw createError({
          statusCode: 400,
          message: 'Date is required in format YYYY-MM-DD',
        })
      }

      console.log('[POST /api/money-transfer/summaries/[date]/audit] Date:', date)

      // Parse and validate request body
      const body = await readBody(event)
      const validated = auditSchema.parse(body)

      console.log('[POST /api/money-transfer/summaries/[date]/audit] Validated data:', validated)

      // Get summary
      const summary = await repo.getDailySummary(date)

      if (!summary) {
        throw createError({
          statusCode: 404,
          message: `No summary found for ${date}. Please complete Step 1 first.`,
        })
      }

      assertDayStatus('audit', summary.workflowStatus)

      if (summary.step1?.status !== 'completed') {
        throw createError({
          statusCode: 400,
          message: 'Step 1 must be completed before conducting audit',
        })
      }

      if (summary.step2?.status !== 'completed') {
        throw createError({
          statusCode: 400,
          message: 'Step 2 must be completed before conducting audit',
        })
      }

      // Get all completed transactions for audit reference
      const transactions = await repo.getTransactionsByDate(date)
      const completed = transactions.filter(t => t.status === 'completed')

      console.log(
        `[POST /api/money-transfer/summaries/[date]/audit] Auditing ${completed.length} transactions`
      )

      const isRejected = validated.auditResult === 'rejected'

      // Determine workflow status: explicit outcome takes priority
      let newWorkflowStatus: 'audited' | 'audited_with_issues' | 'needs_correction'
      if (validated.outcome) {
        newWorkflowStatus = validated.outcome
      } else {
        newWorkflowStatus = isRejected ? 'needs_correction' : 'audited'
      }

      // Send back to Manager (same as BP): keep Step 1, clear Step 2 + audit
      if (newWorkflowStatus === 'needs_correction') {
        const correctedSummary = await repo.requestCorrection(date, {
          notes: validated.issuesFound || validated.auditNotes || '',
          requestedBy: authUser.uid,
        })
        setResponseStatus(event, 200)
        return {
          success: true,
          data: correctedSummary,
          message: 'Sent back to Manager for correction.',
        }
      }

      const now = new Date().toISOString()

      // Build update payload
      const updatePayload: Record<string, any> = {
        auditorVerification: {
          status: 'completed',
          completedAt: now,
          completedBy: authUser.uid,
          completedByName: authUser.name ?? 'Auditor',
          transactionsVerified: validated.transactionsVerified,
          transactionsWithIssues: validated.transactionsWithIssues,
          bankStatementVerified: validated.bankStatementVerified,
          bankStatementAmount: validated.bankStatementAmount,
          bankBalanceMatches: validated.bankBalanceMatches ?? false,
          auditorCash: validated.auditorCash,
          auditNotes: validated.auditNotes,
          issuesFound: validated.issuesFound ? [validated.issuesFound] : undefined,
          auditResult: (isRejected ? 'major_issues' : validated.auditResult) as 'no_issues' | 'minor_issues' | 'major_issues',
          txnIssueStatus: validated.txnIssueStatus,
        },
        workflowStatus: newWorkflowStatus,
      }

      // Update summary with auditor verification data
      const updatedSummary = await repo.updateDailySummary(date, updatePayload)

      console.log(`[POST /api/money-transfer/summaries/[date]/audit] Completed audit for ${date}`)

      setResponseStatus(event, 200)
      return {
        success: true,
        data: updatedSummary,
        message: 'Audit completed successfully. Ready for owner approval.',
        auditSummary: {
          transactionsVerified: validated.transactionsVerified,
          transactionsWithIssues: validated.transactionsWithIssues,
          bankStatementVerified: validated.bankStatementVerified,
          auditResult: validated.auditResult,
          auditResultLabel:
            validated.auditResult === 'no_issues'
              ? '✅ No issues found'
              : validated.auditResult === 'minor_issues'
                ? '⚠️ Minor issues found'
                : '❌ Major issues found',
        },
      }
    })
  } catch (error: any) {
    console.error('[POST /api/money-transfer/summaries/[date]/audit] Error:', error)

    if (error instanceof z.ZodError) {
      console.error('[POST /api/money-transfer/summaries/[date]/audit] Validation error:', error.issues)
      throw createError({
        statusCode: 400,
        message: 'Invalid input',
        data: error.issues,
      })
    }

    if (error.statusCode) {
      throw error
    }

    console.error(
      '[POST /api/money-transfer/summaries/[date]/audit] Unexpected error:',
      error.message
    )
    throw createError({
      statusCode: 500,
      message: `Failed to complete audit: ${error.message}`,
    })
  }
})
