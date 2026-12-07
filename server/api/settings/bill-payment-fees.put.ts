/**
 * PUT /api/settings/bill-payment-fees
 *
 * Update bill-payment fee tiers (per bill type).
 *
 * Request body:
 *   { billTypes: Record<string, { label: string, tiers: FeeTier[] }>, updatedBy?: string } (updatedBy is ignored: who saved comes from the ID token)
 *
 * Response:
 *   { success: boolean, data: BillPaymentFeeConfig }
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

const billTypeConfigSchema = z.object({
  label: z.string().min(1),
  tiers: z.array(tierSchema).min(1),
})

const bodySchema = z.object({
  billTypes: z.record(z.string(), billTypeConfigSchema),
  // ignored — who saved comes from the ID token
  updatedBy: z.string().optional(),
})

export default defineEventHandler(async (event) => {
  const authUser = await requireServerRole(event, ADMIN_ROLES)
  try {
    const raw = await readBody(event)
    const { billTypes } = bodySchema.parse(raw)
    const updatedBy = authUser.name || authUser.uid

    const config = {
      billTypes,
      updatedAt: new Date().toISOString(),
      updatedBy,
    }

    const data = await getSettingsRepository().saveBillPaymentFees(config)

    return { success: true, data }
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      throw createError({ statusCode: 400, message: 'ข้อมูลไม่ถูกต้อง', data: error.issues })
    }
    console.error('❌ PUT /api/settings/bill-payment-fees error:', error)
    throw createError({ statusCode: 500, message: `บันทึกไม่สำเร็จ: ${error.message}` })
  }
})
