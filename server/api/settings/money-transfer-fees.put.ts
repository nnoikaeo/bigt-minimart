/**
 * PUT /api/settings/money-transfer-fees
 *
 * Update money-transfer fee tiers.
 *
 * Request body:
 *   { tiers: MoneyTransferFeeTier[], updatedBy: string }
 *
 * Response:
 *   { success: boolean, data: MoneyTransferFeeConfig }
 */
import { z } from 'zod'
import { getSettingsRepository } from '~/server/utils/repositories'

const tierSchema = z.object({
  id:        z.number().int().positive(),
  label:     z.string().min(1),
  minAmount: z.number().int().nonnegative(),
  maxAmount: z.number().int().positive(),
  fee:       z.number().int().nonnegative(),
})

const bodySchema = z.object({
  tiers:     z.array(tierSchema).min(1),
  updatedBy: z.string().min(1),
})

export default defineEventHandler(async (event) => {
  try {
    const raw = await readBody(event)
    const { tiers, updatedBy } = bodySchema.parse(raw)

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
