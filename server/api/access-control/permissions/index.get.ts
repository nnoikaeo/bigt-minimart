/**
 * GET /api/access-control/permissions
 * Fetch all permissions
 */

import { getAccessControlRepository } from '~/server/utils/repositories'
import { requireServerAuth } from '~/server/utils/serverAuth'

export default defineEventHandler(async (event) => {
  await requireServerAuth(event)
  try {
    const repository = getAccessControlRepository()
    const permissions = await repository.getAllPermissions()

    return {
      success: true,
      data: permissions,
      count: permissions.length,
      message: `Retrieved ${permissions.length} permissions`,
    }
  } catch (error: any) {
    console.error('GET /api/access-control/permissions error:', error)
    setResponseStatus(event, 500)
    return {
      success: false,
      error: error.message || 'Failed to fetch permissions',
    }
  }
})
