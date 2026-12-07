/**
 * PUT /api/users/[id]
 * Update a user (Access Control repository). `role` becomes the primary role and is added to
 * the user's roles when missing.
 */
import { z } from 'zod'
import { getAccessControlRepository } from '~/server/utils/repositories'
import { rolesWithPrimary, toUserView } from '~/server/utils/user-view'
import type { UpdateUserInput } from '~/types/access-control'
import { ADMIN_ROLES, requireServerRole } from '~/server/utils/serverAuth'

const updateUserSchema = z.object({
  displayName: z.string().min(2).optional(),
  role: z.enum(['owner', 'manager', 'assistant_manager', 'cashier', 'auditor']).optional(),
  posNumber: z.union([z.literal(1), z.literal(2)]).transform(val => val?.toString()).optional(),
  isActive: z.boolean().optional(),
})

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
    const body = await readBody(event)
    const validatedData = updateUserSchema.parse(body)

    const repo = getAccessControlRepository()
    const existing = await repo.getUserById(id)
    if (!existing) {
      throw createError({
        statusCode: 404,
        message: 'User not found',
      })
    }

    const input: UpdateUserInput = {
      displayName: validatedData.displayName,
      isActive: validatedData.isActive,
    }
    if (validatedData.role) {
      input.primaryRole = validatedData.role
      input.roles = rolesWithPrimary(existing.roles, validatedData.role)
    }

    const updatedUser = await repo.updateUser(id, input)

    return {
      success: true,
      data: toUserView(updatedUser),
      message: 'User updated successfully',
    }
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      throw createError({
        statusCode: 400,
        message: 'Invalid input',
        data: error.issues,
      })
    }
    if (error.statusCode) throw error
    console.error('Error updating user:', error)
    throw createError({
      statusCode: 500,
      message: error.message || 'Internal server error',
    })
  }
})
