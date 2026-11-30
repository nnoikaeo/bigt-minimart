/**
 * GET /api/settings/money-transfer-fees
 *
 * Returns the current money-transfer fee tier configuration.
 * Falls back to the default tiers when nothing is saved yet (server/repositories/settings.repository.ts).
 */
import { getSettingsRepository } from '~/server/utils/repositories'

export default defineEventHandler(async () => {
  const data = await getSettingsRepository().getMoneyTransferFees()
  return { success: true, data }
})
