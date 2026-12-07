import { getBillPaymentRepository } from '~/server/utils/repositories'
import { requireServerAuth } from '~/server/utils/serverAuth'

export default defineEventHandler(async (event) => {
  await requireServerAuth(event)
  try {
    const query = getQuery(event)
    const tab = query.tab ? Number(query.tab) as 1 | 2 | 3 | 4 | 5 : undefined

    const repo = getBillPaymentRepository()
    await repo.init()
    const favorites = tab
      ? await repo.getFavoritesByTab(tab)
      : await repo.getFavorites()

    return { success: true, data: favorites }
  } catch (error) {
    throw createError({
      statusCode: 500,
      statusMessage: error instanceof Error ? error.message : 'Failed to fetch favorites',
    })
  }
})
