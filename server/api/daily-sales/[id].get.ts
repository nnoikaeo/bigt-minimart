/**
 * GET /api/daily-sales/[id]
 * One daily sales entry (404 when the id is unknown)
 */
import { getSalesRepository } from '~/server/utils/repositories'
import { getSaleOr404 } from '~/server/utils/sales'
import { requireServerAuth } from '~/server/utils/serverAuth'

export default defineEventHandler(async (event) => {
  await requireServerAuth(event)
  const id = getRouterParam(event, 'id')

  if (!id) {
    throw createError({
      statusCode: 400,
      message: 'Missing sales entry ID',
    })
  }

  try {
    const repo = getSalesRepository()
    await repo.init()
    const entry = await getSaleOr404(repo, id)

    return {
      success: true,
      data: entry,
    }
  } catch (error: any) {
    if (error.statusCode) {
      throw error
    }
    console.error('Error fetching sales entry:', error)
    throw createError({
      statusCode: 500,
      message: error.message || 'Internal server error',
    })
  }
})
