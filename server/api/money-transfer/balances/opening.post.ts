import { moneyTransferJsonRepository } from '~/server/repositories/money-transfer-json.repository'
import { requireServerRole } from '~/server/utils/serverAuth'
import { FINANCE_ROLES, assertDayStatus } from '~/server/utils/financeGuards'
import { todayISO } from '~/utils/date'

/**
 * POST /api/money-transfer/balances/opening
 *
 * Set the opening balance (bankAccount) for a given date.
 * Other balance fields (transferCash, serviceFeeTransfer, serviceFeeCash) always start at 0.
 *
 * Body: { date?: string, amount: number, source: 'carryover' | 'manual' } (who set it comes from the ID token)
 * Response: { success: boolean, data: MoneyTransferBalance }
 */
export default defineEventHandler(async (event) => {
  const authUser = await requireServerRole(event, FINANCE_ROLES.manager)
  try {
    await moneyTransferJsonRepository.init()

    const body = await readBody(event)
    const { amount, source } = body
    const date: string = body.date || todayISO()

    if (amount === undefined || amount === null || amount < 0) {
      throw createError({ statusCode: 400, message: 'amount ต้องมีค่า >= 0' })
    }
    if (source !== 'carryover' && source !== 'manual') {
      throw createError({ statusCode: 400, message: "source ต้องเป็น 'carryover' หรือ 'manual'" })
    }

    assertDayStatus('record', (await moneyTransferJsonRepository.getDailySummary(date))?.workflowStatus)

    console.log(`[POST /api/money-transfer/balances/opening] date=${date}, amount=${amount}, source=${source}`)

    const balance = await moneyTransferJsonRepository.setOpeningBalance(date, amount, source, authUser.uid)

    // The day's summary starts with real work (opening balance / first transaction), not on page view
    if (!(await moneyTransferJsonRepository.getDailySummary(date))) {
      await moneyTransferJsonRepository.createDailySummary(date)
    }

    console.log(`[POST /api/money-transfer/balances/opening] Opening balance set:`, balance.bankAccount)

    return { success: true, data: balance }
  } catch (error: any) {
    if (error.statusCode) throw error
    console.error('[POST /api/money-transfer/balances/opening] Error:', error)
    throw createError({ statusCode: 500, message: error.message })
  }
})
