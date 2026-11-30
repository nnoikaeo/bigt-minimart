import { getBillPaymentRepository } from '~/server/utils/repositories'
import { requireServerRole } from '~/server/utils/serverAuth'
import { FINANCE_ROLES, assertDayStatus } from '~/server/utils/financeGuards'

/**
 * PUT /api/bill-payment/transactions/[id]
 *
 * Update transaction fields. A draft stays draft — it leaves the queue only via
 * POST /:id/complete or PUT /:id/status (cancel).
 */
export default defineEventHandler(async (event) => {
  await requireServerRole(event, FINANCE_ROLES.manager)
  try {
    await getBillPaymentRepository().init()

    const id = event.context.params?.id
    if (!id) throw createError({ statusCode: 400, message: 'Transaction ID required' })

    const updates = await readBody(event)
    const existing = await getBillPaymentRepository().getTransaction(id)
    assertDayStatus('record', (await getBillPaymentRepository().getDailySummary(existing.date))?.workflowStatus)
    if (existing.status === 'draft') updates.status = 'draft'

    const updated = await getBillPaymentRepository().updateTransaction(id, updates)

    return { success: true, data: updated }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: `Failed to update transaction: ${error.message}` })
  }
})
