import { z } from 'zod'
import { requireServerRole } from '~/server/utils/serverAuth'
import { FINANCE_ROLES, assertDayStatus } from '~/server/utils/financeGuards'
import { getBillPaymentRepository } from '~/server/utils/repositories'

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
    const body = await readBody(event)
    const { date, amount, source } = schema.parse(body)

    // One unit of work: the day-status check, balance and summary writes commit together
    return await getBillPaymentRepository().runInTransaction(async (repo) => {
      assertDayStatus('record', (await repo.getDailySummary(date))?.workflowStatus)

      const balance = await repo.setOpeningBalance(date, amount, source, authUser.uid)

      // The day's summary starts with real work (opening balance / first transaction), not on page view
      if (!(await repo.getDailySummary(date))) {
        await repo.createDailySummary(date)
      }

      return { success: true, data: balance }
    })
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      throw createError({ statusCode: 400, message: 'Invalid input', data: error.issues })
    }
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: `Failed to set opening balance: ${error.message}` })
  }
})
