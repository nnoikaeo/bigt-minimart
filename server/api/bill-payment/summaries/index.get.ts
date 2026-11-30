import { getBillPaymentRepository } from '~/server/utils/repositories'

/**
 * GET /api/bill-payment/summaries
 */
export default defineEventHandler(async (event) => {
  try {
    await getBillPaymentRepository().init()
    const summaries = await getBillPaymentRepository().getAllSummaries()
    return { success: true, data: summaries, count: summaries.length }
  } catch (error: any) {
    throw createError({ statusCode: 500, message: `Failed to fetch summaries: ${error.message}` })
  }
})
