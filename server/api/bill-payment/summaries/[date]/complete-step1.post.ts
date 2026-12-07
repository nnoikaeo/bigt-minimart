import { getBillPaymentRepository } from '~/server/utils/repositories'
import { requireServerRole } from '~/server/utils/serverAuth'
import { FINANCE_ROLES, assertDayStatus } from '~/server/utils/financeGuards'

/**
 * POST /api/bill-payment/summaries/[date]/complete-step1
 * WF 3.1: Manager finishes recording transactions
 */
export default defineEventHandler(async (event) => {
  const authUser = await requireServerRole(event, FINANCE_ROLES.manager)
  try {
    const date = event.context.params?.date
    if (!date) throw createError({ statusCode: 400, message: 'Date required' })

    // Identity derived from server-verified token, not client-supplied body
    const userId = authUser.uid
    const userName = authUser.name ?? 'Manager'

    // One unit of work: the counts are read and the summary written together
    return await getBillPaymentRepository().runInTransaction(async (repo) => {
      const txns = await repo.getTransactionsByDate(date)
      if (txns.length === 0) {
        throw createError({ statusCode: 400, message: 'ต้องมีรายการอย่างน้อย 1 รายการก่อนไปขั้นตอนที่ 2' })
      }

      const successTxns = txns.filter(t => t.status === 'completed')
      const failedTxns = txns.filter(t => t.status === 'cancelled')

      const summary = await repo.getDailySummary(date)
      assertDayStatus('step1', summary?.workflowStatus)
      if (!summary) await repo.createDailySummary(date)

      const now = new Date().toISOString()
      const updatedSummary = await repo.updateDailySummary(date, {
        workflowStatus: 'step1_completed',
        step1CompletedAt: now,
        step1CompletedBy: userId,
        step1CompletedByName: userName,
        step1TotalTransactions: txns.length,
        step1SuccessTransactions: successTxns.length,
        step1FailedTransactions: failedTxns.length,
        step1TotalAmount: successTxns.reduce((s, t) => s + t.amount, 0),
        step1TotalCommission: successTxns.reduce((s, t) => s + (t.commission ?? 0), 0),
      })

      return {
        success: true,
        data: updatedSummary,
        message: 'Step 1 complete. Status: step1_completed.',
      }
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: `Failed to complete Step 1: ${error.message}` })
  }
})
