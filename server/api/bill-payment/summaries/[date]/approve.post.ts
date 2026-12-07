import { z } from 'zod'
import { getBillPaymentRepository } from '~/server/utils/repositories'
import { requireServerRole } from '~/server/utils/serverAuth'
import { FINANCE_ROLES, assertDayStatus } from '~/server/utils/financeGuards'

const schema = z.object({
  decision: z.enum(['approved', 'approved_with_notes', 'needs_correction']),
  approvalNotes: z.string().optional(),
})

/**
 * POST /api/bill-payment/summaries/[date]/approve
 * WF 3.3: Owner approval
 */
export default defineEventHandler(async (event) => {
  const authUser = await requireServerRole(event, FINANCE_ROLES.owner)
  try {
    const date = event.context.params?.date
    if (!date) throw createError({ statusCode: 400, message: 'Date required' })

    const body = await readBody(event)
    const validated = schema.parse(body)

    // One unit of work: the day-status check and the decision commit together
    return await getBillPaymentRepository().runInTransaction(async (repo) => {
      const summary = await repo.getDailySummary(date)
      if (!summary) throw createError({ statusCode: 404, message: `No summary for ${date}` })
      assertDayStatus('approve', summary.workflowStatus)

      const updatedSummary = await repo.submitOwnerApproval(date, {
        ...validated,
        approvedBy: authUser.uid,
        approvedByName: authUser.name ?? 'Owner',
      })

      return { success: true, data: updatedSummary, message: 'Approval submitted.' }
    })
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      throw createError({ statusCode: 400, message: 'Invalid input', data: error.issues })
    }
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: `Failed to submit approval: ${error.message}` })
  }
})
