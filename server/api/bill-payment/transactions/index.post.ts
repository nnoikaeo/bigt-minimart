import { z } from 'zod'
import { getBillPaymentRepository } from '~/server/utils/repositories'
import { requireServerRole } from '~/server/utils/serverAuth'
import { FINANCE_ROLES, assertDayStatus } from '~/server/utils/financeGuards'

const schema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  timestamp: z.string().optional(),
  transactionType: z.enum(['bill_payment', 'owner_deposit']),
  billType: z.enum(['utility', 'telecom', 'loan', 'other']).optional(),
  amount: z.number().nonnegative(),
  commission: z.number().nonnegative().default(0),
  customerName: z.string().optional(),
  notes: z.string().optional(),
  recordedBy: z.string(),
  recordedAt: z.string().optional(),
})

/**
 * POST /api/bill-payment/transactions
 *
 * Draft queue: bill_payment always starts as 'draft' (no balance impact) and is
 * completed via POST /:id/complete after the bank-app step succeeds.
 * owner_deposit is recorded as 'completed' immediately.
 */
export default defineEventHandler(async (event) => {
  const authUser = await requireServerRole(event, FINANCE_ROLES.manager)
  try {
    const body = await readBody(event)
    const validated = schema.parse(body)

    // One unit of work: the day-status check, transaction, balance and summary commit together
    const txn = await getBillPaymentRepository().runInTransaction(async (repo) => {
      assertDayStatus('record', (await repo.getDailySummary(validated.date))?.workflowStatus)

      const now = new Date().toISOString()
      const created = await repo.addTransaction({
        ...validated,
        status: validated.transactionType === 'owner_deposit' ? 'completed' : 'draft',
        timestamp: validated.timestamp ?? now,
        recordedAt: validated.recordedAt ?? now,
        recordedBy: authUser.uid, // server-verified identity overrides client-supplied value
      })

      // First transaction of the day starts its summary (see balances/opening.post.ts)
      if (!(await repo.getDailySummary(validated.date))) {
        await repo.createDailySummary(validated.date)
      }
      return created
    })

    setResponseStatus(event, 201)
    return { success: true, data: txn }
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      throw createError({ statusCode: 400, message: 'Invalid input', data: error.issues })
    }
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: `Failed to create transaction: ${error.message}` })
  }
})
