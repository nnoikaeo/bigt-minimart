/**
 * GET /api/access-control/roles
 * Fetch all roles
 */

import { getAccessControlRepository } from '~/server/utils/repositories'
import { requireServerAuth } from '~/server/utils/serverAuth'

export default defineEventHandler(async (event) => {
  await requireServerAuth(event)
  try {
    const repository = getAccessControlRepository()
    const roles = await repository.getAllRoles()

    return {
      success: true,
      data: roles,
      count: roles.length,
      message: `Retrieved ${roles.length} roles`,
    }
  } catch (error: any) {
    console.error('GET /api/access-control/roles error:', error)
    setResponseStatus(event, 500)
    return {
      success: false,
      error: error.message || 'Failed to fetch roles',
    }
  }
})
