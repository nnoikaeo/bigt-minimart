import { getMoneyTransferRepository } from '~/server/utils/repositories'
import { requireServerAuth } from '~/server/utils/serverAuth'

/**
 * GET /api/money-transfer/balances/[date]
 *
 * Get balance for a specific date (YYYY-MM-DD).
 * Used by the service page when viewing a past date so that
 * isOpeningSet reflects the correct date's balance.
 *
 * Response: { success: boolean, data: MoneyTransferBalance }
 */
export default defineEventHandler(async (event) => {
  await requireServerAuth(event)
  try {
    await getMoneyTransferRepository().init()

    const date = event.context.params?.date
    if (!date) {
      throw createError({ statusCode: 400, message: 'Date is required in format YYYY-MM-DD' })
    }

    const balance = await getMoneyTransferRepository().getCurrentBalance(date)

    return { success: true, data: balance }
  } catch (error: any) {
    console.error('[GET /api/money-transfer/balances/[date]] Error:', error)
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: `Failed to fetch balance: ${error.message}` })
  }
})
