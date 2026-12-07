/**
 * POST /api/daily-sales/[id]/approve
 *
 * Approve a daily sales entry (Owner only)
 * Changes status to 'approved' and records approval metadata
 *
 * Request body: none (approval action)
 * Response: { success: boolean, data: DailySalesEntry, message: string }
 *
 * Login + permission 'approve-sales' (Owner by default; role permissions, /admin/access-control).
 * approvedBy = the uid from the ID token.
 * Status requirement: entry must be 'pending'
 */

import { getSalesRepository } from '~/server/utils/repositories'
import { getSaleOr404 } from '~/server/utils/sales'
import type { DailySalesEntry } from '~/types/repositories'
import { requireServerPermission } from '~/server/utils/serverAuth'
import { PERMISSIONS } from '~/types/permissions'

export default defineEventHandler(async (event) => {
  const authUser = await requireServerPermission(event, PERMISSIONS.APPROVE_SALES)
  const id = getRouterParam(event, 'id')

  console.log('[POST /api/daily-sales/[id]/approve] REQUEST START')
  console.log('[POST /api/daily-sales/[id]/approve] ID:', id)

  if (!id) {
    throw createError({
      statusCode: 400,
      message: 'Missing sales entry ID',
    })
  }

  try {
    const userId = authUser.uid
    console.log('[POST /api/daily-sales/[id]/approve] User:', userId)

    // Status check + update as one unit (two approvals at once cannot both pass)
    const approvedEntry = await getSalesRepository().runInTransaction(async (repo) => {
      const existingEntry = await getSaleOr404(repo, id)

      if (existingEntry.status === 'approved') {
        throw createError({
          statusCode: 400,
          message: 'Entry is already approved',
        })
      }

      if (existingEntry.status !== 'pending') {
        throw createError({
          statusCode: 400,
          message: 'Only pending entries can be approved',
        })
      }

      console.log('[POST /api/daily-sales/[id]/approve] Approving entry:', id)

      const approvalData: Partial<DailySalesEntry> = {
        status: 'approved',
        approvedAt: new Date().toISOString(),
        approvedBy: userId,
      }
      return repo.update(id, approvalData)
    })

    console.log('[POST /api/daily-sales/[id]/approve] Entry approved:', approvedEntry)

    return {
      success: true,
      data: approvedEntry,
      message: 'Sales entry approved successfully',
    }
  } catch (error: any) {
    if (error.statusCode) {
      throw error
    }
    console.error('[POST /api/daily-sales/[id]/approve] Error:', error)
    throw createError({
      statusCode: 500,
      message: error.message || 'Internal server error',
    })
  }
})
