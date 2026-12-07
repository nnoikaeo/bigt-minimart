/**
 * DELETE /api/users/[id]
 * Soft delete: the user is set inactive (Access Control repository), as before.
 * Hard delete is DELETE /api/access-control/users/[id].
 */
import { getAccessControlRepository } from '~/server/utils/repositories'
import { ADMIN_ROLES, requireServerRole } from '~/server/utils/serverAuth'

export default defineEventHandler(async (event) => {
  await requireServerRole(event, ADMIN_ROLES)
  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({
      statusCode: 400,
      message: 'User ID is required',
    })
  }

  try {
    await getAccessControlRepository().updateUser(id, { isActive: false })

    return {
      success: true,
      message: 'User deleted successfully',
    }
  } catch (error: any) {
    if (error.message === 'User not found') {
      throw createError({
        statusCode: 404,
        message: 'User not found',
      })
    }
    console.error('Error deleting user:', error)
    throw createError({
      statusCode: 500,
      message: error.message || 'Internal server error',
    })
  }
})
