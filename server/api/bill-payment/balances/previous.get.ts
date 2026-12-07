import { getBillPaymentRepository } from '~/server/utils/repositories'
import { requireServerAuth } from '~/server/utils/serverAuth'

/**
 * GET /api/bill-payment/balances/previous?date=YYYY-MM-DD
 */
export default defineEventHandler(async (event) => {
  await requireServerAuth(event)
  try {
    await getBillPaymentRepository().init()

    const query = getQuery(event)
    const date = query.date as string
    if (!date) throw createError({ statusCode: 400, message: 'date query param required' })

    const balance = await getBillPaymentRepository().getPreviousDayBalance(date)

    return { success: true, data: balance }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: `Failed to fetch previous balance: ${error.message}` })
  }
})
