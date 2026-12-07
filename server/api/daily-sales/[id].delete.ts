import { getSalesRepository } from '~/server/utils/repositories'
import { getSaleOr404 } from '~/server/utils/sales'
import { requireServerPermission } from '~/server/utils/serverAuth'
import { PERMISSIONS } from '~/types/permissions'

/**
 * DELETE /api/daily-sales/[id]
 * 
 * Delete a daily sales entry
 * Uses Repository Pattern for flexible data source switching
 * Login + permission 'delete-sales' (role permissions, /admin/access-control).
 * 
 * Response: { success: boolean, message: string }
 */

export default defineEventHandler(async (event) => {
  const authUser = await requireServerPermission(event, PERMISSIONS.DELETE_SALES)
  const id = getRouterParam(event, 'id')

  if (!id) {
    throw createError({
      statusCode: 400,
      message: 'Missing sales entry ID',
    })
  }

  try {
    console.log('[DELETE /api/daily-sales/[id]] User:', authUser.uid)

    // Check + delete as one unit
    await getSalesRepository().runInTransaction(async (repo) => {
      await getSaleOr404(repo, id)
      console.log('[DELETE /api/daily-sales/[id]] Deleting entry:', id)
      await repo.delete(id)
    })

    return {
      success: true,
      message: 'Sales entry deleted successfully',
    }
  } catch (error: any) {
    if (error.statusCode) {
      throw error
    }
    console.error('Error deleting sales entry:', error)
    throw createError({
      statusCode: 500,
      message: error.message || 'Internal server error',
    })
  }
})
