import { getBillPaymentRepository } from '~/server/utils/repositories'
import { todayISO } from '~/utils/date'
import { requireServerAuth } from '~/server/utils/serverAuth'

/**
 * GET /api/bill-payment/balances/current
 * Returns balance for today
 */
export default defineEventHandler(async (event) => {
  await requireServerAuth(event)
  try {
    await getBillPaymentRepository().init()

    const today = todayISO()
    const balance = await getBillPaymentRepository().getCurrentBalance(today)

    return { success: true, data: balance }
  } catch (error: any) {
    throw createError({ statusCode: 500, message: `Failed to fetch current balance: ${error.message}` })
  }
})
