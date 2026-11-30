/**
 * GET /api/settings/bill-payment-fees
 *
 * Returns the current bill-payment fee tier configuration (per bill type).
 * Falls back to the default tiers when nothing is saved yet (server/repositories/settings.repository.ts).
 */
import { getSettingsRepository } from '~/server/utils/repositories'

export default defineEventHandler(async () => {
  const data = await getSettingsRepository().getBillPaymentFees()
  return { success: true, data }
})
