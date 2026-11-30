import { getBillPaymentRepository } from '~/server/utils/repositories'
import { requireServerRole } from '~/server/utils/serverAuth'
import { FINANCE_ROLES, assertDayStatus } from '~/server/utils/financeGuards'

/**
 * DELETE /api/bill-payment/transactions/[id]
 */
export default defineEventHandler(async (event) => {
  await requireServerRole(event, FINANCE_ROLES.manager)
  try {
    await getBillPaymentRepository().init()

    const id = event.context.params?.id
    if (!id) throw createError({ statusCode: 400, message: 'Transaction ID required' })

    const existing = await getBillPaymentRepository().getTransaction(id)
    assertDayStatus('record', (await getBillPaymentRepository().getDailySummary(existing.date))?.workflowStatus)

    await getBillPaymentRepository().deleteTransaction(id)

    return { success: true, message: `Transaction ${id} deleted` }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: `Failed to delete transaction: ${error.message}` })
  }
})
