/**
 * GET /api/settings/money-transfer-fees
 *
 * Returns the current money-transfer fee tier configuration.
 * Falls back to the default tiers when nothing is saved yet (server/repositories/settings.repository.ts).
 */
import { getSettingsRepository } from '~/server/utils/repositories'
import { requireServerAuth } from '~/server/utils/serverAuth'

export default defineEventHandler(async (event) => {
  await requireServerAuth(event)
  const data = await getSettingsRepository().getMoneyTransferFees()
  return { success: true, data }
})
