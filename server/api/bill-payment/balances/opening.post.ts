import { z } from 'zod'
import { requireServerRole } from '~/server/utils/serverAuth'
import { FINANCE_ROLES, assertDayStatus } from '~/server/utils/financeGuards'
import { billPaymentJsonRepository } from '~/server/repositories/bill-payment-json.repository'

const schema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount: z.number().nonnegative(),
  source: z.enum(['carryover', 'manual']),
})

/**
 * POST /api/bill-payment/balances/opening
 */
export default defineEventHandler(async (event) => {
  const authUser = await requireServerRole(event, FINANCE_ROLES.manager)
  try {
    await billPaymentJsonRepository.init()

    const body = await readBody(event)
    const { date, amount, source } = schema.parse(body)
    assertDayStatus('record', (await billPaymentJsonRepository.getDailySummary(date))?.workflowStatus)

    const balance = await billPaymentJsonRepository.setOpeningBalance(date, amount, source, authUser.uid)

    // The day's summary starts with real work (opening balance / first transaction), not on page view
    if (!(await billPaymentJsonRepository.getDailySummary(date))) {
      await billPaymentJsonRepository.createDailySummary(date)
    }

    return { success: true, data: balance }
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      throw createError({ statusCode: 400, message: 'Invalid input', data: error.issues })
    }
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: `Failed to set opening balance: ${error.message}` })
  }
})
