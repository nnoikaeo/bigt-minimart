import { getBillPaymentRepository } from '~/server/utils/repositories'
import { requireServerRole } from '~/server/utils/serverAuth'
import { FINANCE_ROLES, assertDayStatus } from '~/server/utils/financeGuards'

/**
 * DELETE /api/bill-payment/transactions/[id]
 */
export default defineEventHandler(async (event) => {
  await requireServerRole(event, FINANCE_ROLES.manager)
  try {
    const id = event.context.params?.id
    if (!id) throw createError({ statusCode: 400, message: 'Transaction ID required' })

    // One unit of work: the day-status check, delete and balance recalculation commit together
    return await getBillPaymentRepository().runInTransaction(async (repo) => {
      const existing = await repo.getTransaction(id)
      assertDayStatus('record', (await repo.getDailySummary(existing.date))?.workflowStatus)

      await repo.deleteTransaction(id)

      return { success: true, message: `Transaction ${id} deleted` }
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: `Failed to delete transaction: ${error.message}` })
  }
})
