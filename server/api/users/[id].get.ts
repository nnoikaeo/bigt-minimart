/**
 * GET /api/users/[id]
 * One user (Access Control repository), 404 when unknown
 */
import { getAccessControlRepository } from '~/server/utils/repositories'
import { toUserView } from '~/server/utils/user-view'
import { requireServerAuth } from '~/server/utils/serverAuth'

export default defineEventHandler(async (event) => {
  await requireServerAuth(event)
  const id = getRouterParam(event, 'id')
  if (!id) {
    throw createError({
      statusCode: 400,
      message: 'User ID is required',
    })
  }

  try {
    const user = await getAccessControlRepository().getUserById(id)
    if (!user) {
      throw createError({
        statusCode: 404,
        message: 'User not found',
      })
    }

    return {
      success: true,
      data: toUserView(user),
    }
  } catch (error: any) {
    if (error.statusCode) throw error
    console.error('Error getting user:', error)
    throw createError({
      statusCode: 500,
      message: error.message || 'Internal server error',
    })
  }
})
