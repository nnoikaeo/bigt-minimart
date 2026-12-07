/**
 * PUT /api/settings/money-transfer-fees
 *
 * Update money-transfer fee tiers.
 *
 * Request body:
 *   { tiers: MoneyTransferFeeTier[], updatedBy?: string } (updatedBy is ignored: who saved comes from the ID token)
 *
 * Response:
 *   { success: boolean, data: MoneyTransferFeeConfig }
 */
import { z } from 'zod'
import { getSettingsRepository } from '~/server/utils/repositories'
import { ADMIN_ROLES, requireServerRole } from '~/server/utils/serverAuth'

const tierSchema = z.object({
  id:        z.number().int().positive(),
  label:     z.string().min(1),
  minAmount: z.number().int().nonnegative(),
  maxAmount: z.number().int().positive(),
  fee:       z.number().int().nonnegative(),
})

const bodySchema = z.object({
  tiers:     z.array(tierSchema).min(1),
  // ignored — who saved comes from the ID token
  updatedBy: z.string().optional(),
})

export default defineEventHandler(async (event) => {
  const authUser = await requireServerRole(event, ADMIN_ROLES)
  try {
    const raw = await readBody(event)
    const { tiers } = bodySchema.parse(raw)
    const updatedBy = authUser.name || authUser.uid

    const config = {
      tiers,
      updatedAt: new Date().toISOString(),
      updatedBy,
    }

    const data = await getSettingsRepository().saveMoneyTransferFees(config)

    return { success: true, data }
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      throw createError({ statusCode: 400, message: 'ข้อมูลไม่ถูกต้อง', data: error.issues })
    }
    console.error('❌ PUT /api/settings/money-transfer-fees error:', error)
    throw createError({ statusCode: 500, message: `บันทึกไม่สำเร็จ: ${error.message}` })
  }
})
