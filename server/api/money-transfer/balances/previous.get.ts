import { getMoneyTransferRepository } from '~/server/utils/repositories'
import { todayISO } from '~/utils/date'
import { requireServerAuth } from '~/server/utils/serverAuth'

/**
 * GET /api/money-transfer/balances/previous?date=YYYY-MM-DD
 *
 * Get the balance record for the day before the given date.
 * Used to pre-fill Carry-over opening balance.
 *
 * Response: { success: boolean, data: MoneyTransferBalance | null }
 */
export default defineEventHandler(async (event) => {
  await requireServerAuth(event)
  try {
    await getMoneyTransferRepository().init()

    const query = getQuery(event)
    const date = (query.date as string) || todayISO()

    console.log(`[GET /api/money-transfer/balances/previous] Fetching previous day balance for ${date}`)

    const balance = await getMoneyTransferRepository().getPreviousDayBalance(date)

    console.log(`[GET /api/money-transfer/balances/previous] Result:`, balance ? balance.date : 'not found')

    return { success: true, data: balance }
  } catch (error: any) {
    console.error('[GET /api/money-transfer/balances/previous] Error:', error)
    throw createError({ statusCode: 500, message: error.message })
  }
})
