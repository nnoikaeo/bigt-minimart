import { getMoneyTransferRepository } from '~/server/utils/repositories'
import { requireServerRole } from '~/server/utils/serverAuth'
import { FINANCE_ROLES, assertDayStatus } from '~/server/utils/financeGuards'

/**
 * DELETE /api/money-transfer/transactions/:id
 *
 * Delete a draft transaction by ID.
 * Only draft transactions can be deleted.
 */
export default defineEventHandler(async (event) => {
  await requireServerRole(event, FINANCE_ROLES.manager)
  const id = getRouterParam(event, 'id')

  if (!id) {
    throw createError({ statusCode: 400, message: 'Transaction ID is required' })
  }

  try {
    // One unit of work: the checks, balance, transaction and summary writes commit together
    return await getMoneyTransferRepository().runInTransaction(async (repo) => {
      const transaction = await repo.getTransaction(id)
      assertDayStatus('record', (await repo.getDailySummary(transaction.date))?.workflowStatus)

      if (transaction.status !== 'draft') {
        throw createError({
          statusCode: 422,
          message: 'Only draft transactions can be deleted',
        })
      }

      await repo.deleteTransaction(id)
      console.log(`[DELETE /api/money-transfer/transactions/${id}] Deleted successfully`)

      return { success: true, message: 'Transaction deleted successfully' }
    })
  } catch (error: any) {
    console.error(`[DELETE /api/money-transfer/transactions/${id}] Error:`, error)

    if (error.statusCode) throw error

    if (error.message?.includes('not found')) {
      throw createError({ statusCode: 404, message: `Transaction ${id} not found` })
    }

    throw createError({ statusCode: 500, message: `Failed to delete transaction: ${error.message}` })
  }
})
