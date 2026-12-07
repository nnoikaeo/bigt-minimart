/**
 * GET /api/users?role=cashier
 * Active users (Access Control repository); `role` keeps users who have that role
 */
import { getAccessControlRepository } from '~/server/utils/repositories'
import { activeUsersWithRole, toUserView } from '~/server/utils/user-view'
import { requireServerAuth } from '~/server/utils/serverAuth'

export default defineEventHandler(async (event) => {
  await requireServerAuth(event)
  try {
    const roleFilter = getQuery(event).role as string | undefined
    const users = activeUsersWithRole(await getAccessControlRepository().getAllUsers(), roleFilter).map(toUserView)

    return {
      success: true,
      data: users,
      count: users.length,
    }
  } catch (error: any) {
    console.error('Error getting users:', error)
    throw createError({
      statusCode: 500,
      message: error.message || 'Internal server error',
    })
  }
})
