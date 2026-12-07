import { getBillPaymentRepository } from '~/server/utils/repositories'
import { requireServerRole } from '~/server/utils/serverAuth'
import { FINANCE_ROLES, assertDayStatus } from '~/server/utils/financeGuards'

/**
 * POST /api/bill-payment/transactions/[id]/complete
 * Transition a queued draft to completed ("ดำเนินการ") — bill_payment requires
 * enough bank-account balance.
 */
export default defineEventHandler(async (event) => {
  await requireServerRole(event, FINANCE_ROLES.manager)
  try {
    const id = event.context.params?.id
    if (!id) throw createError({ statusCode: 400, message: 'Transaction ID required' })

    // One unit of work: the balance check, completion and balance recalculation commit together
    return await getBillPaymentRepository().runInTransaction(async (repo) => {
      const txn = await repo.getTransaction(id)
      assertDayStatus('record', (await repo.getDailySummary(txn.date))?.workflowStatus)
      if (txn.status !== 'draft') {
        throw createError({ statusCode: 400, message: `Cannot complete transaction with status '${txn.status}' — only 'draft' transactions can be completed` })
      }

      // bill_payment is paid from the bank account
      if (txn.transactionType === 'bill_payment') {
        const balance = await repo.getCurrentBalance(txn.date)
        const available = balance.bankAccount ?? 0
        if (available < txn.amount) {
          throw createError({
            statusCode: 400,
            message: `ยอดในบัญชีไม่พอ (มี ${available} ฿ ขาด ${txn.amount - available} ฿)`,
            data: { reason: 'insufficient_funds', available, required: txn.amount },
          })
        }
      }

      const updated = await repo.updateTransaction(id, {
        status: 'completed',
        draftReason: undefined,
        statusNote: undefined,
      })

      return { success: true, data: updated }
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: `Failed to complete transaction: ${error.message}` })
  }
})
