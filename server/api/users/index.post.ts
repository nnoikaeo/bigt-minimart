/**
 * POST /api/users
 * Create a user with one role (Access Control repository: roles = [role], primaryRole = role).
 * The password is validated but not used: Firebase Auth accounts are not created here.
 */
import { z } from 'zod'
import { getAccessControlRepository } from '~/server/utils/repositories'
import { toUserView } from '~/server/utils/user-view'
import { ADMIN_ROLES, requireServerRole } from '~/server/utils/serverAuth'

const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  displayName: z.string().min(2),
  role: z.enum(['owner', 'manager', 'assistant_manager', 'cashier', 'auditor']),
  posNumber: z.union([z.literal(1), z.literal(2)]).transform(val => val?.toString()).optional(),
})

export default defineEventHandler(async (event) => {
  await requireServerRole(event, ADMIN_ROLES)
  try {
    const body = await readBody(event)
    const validatedData = createUserSchema.parse(body)

    const newUser = await getAccessControlRepository().createUser({
      email: validatedData.email,
      displayName: validatedData.displayName,
      roles: [validatedData.role],
      primaryRole: validatedData.role,
    })

    return {
      success: true,
      data: toUserView(newUser),
      message: 'User created successfully',
    }
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      throw createError({
        statusCode: 400,
        message: 'Invalid input',
        data: error.issues,
      })
    }
    if (error.message?.includes('already exists')) {
      throw createError({
        statusCode: 409,
        message: error.message,
      })
    }
    console.error('Error creating user:', error)
    throw createError({
      statusCode: 500,
      message: error.message || 'Internal server error',
    })
  }
})
