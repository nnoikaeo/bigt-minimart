import { getBillPaymentRepository } from '~/server/utils/repositories'
import { requireServerAuth } from '~/server/utils/serverAuth'

/**
 * GET /api/bill-payment/summaries/[date]
 */
export default defineEventHandler(async (event) => {
  await requireServerAuth(event)
  try {
    await getBillPaymentRepository().init()

    const date = event.context.params?.date
    if (!date) throw createError({ statusCode: 400, message: 'Date required' })

    const summary = await getBillPaymentRepository().getDailySummary(date)
    // Return 200 with null data for dates without a summary yet —
    // the client treats absence as "new date" (not an error)
    return { success: true, data: summary ?? null }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: `Failed to fetch summary: ${error.message}` })
  }
})
