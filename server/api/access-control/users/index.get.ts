/**
 * GET /api/access-control/users
 * Fetch all users with their roles
 */

import { getAccessControlRepository } from '~/server/utils/repositories'
import { requireServerAuth } from '~/server/utils/serverAuth'

export default defineEventHandler(async (event) => {
  await requireServerAuth(event)
  try {
    const repository = getAccessControlRepository()
    const users = await repository.getAllUsers()

    return {
      success: true,
      data: users,
      count: users.length,
      message: `Retrieved ${users.length} users`,
    }
  } catch (error: any) {
    console.error('GET /api/access-control/users error:', error)
    setResponseStatus(event, 500)
    return {
      success: false,
      error: error.message || 'Failed to fetch users',
    }
  }
})
