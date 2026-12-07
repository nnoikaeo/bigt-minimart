import { getBillPaymentRepository } from '~/server/utils/repositories'
import { requireServerAuth } from '~/server/utils/serverAuth'

/**
 * GET /api/bill-payment/balances/[date]
 */
export default defineEventHandler(async (event) => {
  await requireServerAuth(event)
  try {
    await getBillPaymentRepository().init()

    const date = event.context.params?.date
    if (!date) throw createError({ statusCode: 400, message: 'Date required' })

    const balance = await getBillPaymentRepository().getCurrentBalance(date)

    return { success: true, data: balance }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: `Failed to fetch balance: ${error.message}` })
  }
})
