import { getBillPaymentRepository } from '~/server/utils/repositories'
import { nextFavoriteOrder } from '~/server/utils/favorites'
import { requireServerRole } from '~/server/utils/serverAuth'
import { FINANCE_ROLES } from '~/server/utils/financeGuards'
import type { BillPaymentFavorite } from '~/types/bill-payment'

export default defineEventHandler(async (event) => {
  await requireServerRole(event, FINANCE_ROLES.manager)
  try {
    const body = await readBody(event)

    const tab = Number(body.tab)
    if (!tab || tab < 1 || tab > 5) {
      throw createError({ statusCode: 400, statusMessage: 'tab must be 1–5' })
    }
    if (!body.label?.trim()) {
      throw createError({ statusCode: 400, statusMessage: 'label is required' })
    }

    // One unit of work: the next order in the tab is read and the favorite added together
    const created = await getBillPaymentRepository().runInTransaction(async (repo) => {
      const tabItems = await repo.getFavoritesByTab(tab as 1 | 2 | 3 | 4 | 5)
      const nextOrder = nextFavoriteOrder(tabItems) // always last, even after a delete (BUG-061)

      const data: Omit<BillPaymentFavorite, 'id' | 'createdAt'> = {
        tab: tab as 1 | 2 | 3 | 4 | 5,
        order: nextOrder,
        label: body.label.trim(),
        customerName: body.customerName?.trim() || undefined,
        billType: body.billType || undefined,
        defaultAmount: body.defaultAmount ? Number(body.defaultAmount) : undefined,
        defaultCommission: body.defaultCommission ? Number(body.defaultCommission) : undefined,
      }

      return repo.addFavorite(data)
    })
    return { success: true, data: created }
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to add favorite',
    })
  }
})
