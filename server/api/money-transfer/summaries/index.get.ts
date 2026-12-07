import { getMoneyTransferRepository } from '~/server/utils/repositories'
import { requireServerAuth } from '~/server/utils/serverAuth'

/**
 * GET /api/money-transfer/summaries
 *
 * Fetch all daily summaries sorted by date descending.
 * Used by the History Page (WF 2.0) to show the list of all days.
 *
 * Response: { success: boolean, data: MoneyTransferDailySummary[] }
 */
export default defineEventHandler(async (event) => {
  await requireServerAuth(event)
  try {
    await getMoneyTransferRepository().init()

    const summaries = await getMoneyTransferRepository().getAllSummaries()

    return {
      success: true,
      data: summaries,
    }
  } catch (error: any) {
    console.error('[GET /api/money-transfer/summaries] Error:', error)

    throw createError({
      statusCode: 500,
      message: error.message || 'Failed to fetch summaries',
    })
  }
})
