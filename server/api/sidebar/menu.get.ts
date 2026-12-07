/**
 * GET /api/sidebar/menu
 * Fetch sidebar menu configuration with role-based access control
 */

import { getAccessControlRepository } from '~/server/utils/repositories'
import { requireServerAuth } from '~/server/utils/serverAuth'

export default defineEventHandler(async (event) => {
  await requireServerAuth(event)
  try {
    const repository = getAccessControlRepository()
    const menu = await repository.getSidebarMenu()

    return {
      success: true,
      data: menu,
      message: 'Sidebar menu retrieved successfully',
    }
  } catch (error: any) {
    console.error('GET /api/sidebar/menu error:', error)
    setResponseStatus(event, 500)
    return {
      success: false,
      error: error.message || 'Failed to fetch sidebar menu',
    }
  }
})
