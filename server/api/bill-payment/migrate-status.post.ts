import { getBillPaymentRepository } from '~/server/utils/repositories'
import { requireServerRole } from '~/server/utils/serverAuth'
import { FINANCE_ROLES } from '~/server/utils/financeGuards'

/**
 * POST /api/bill-payment/migrate-status
 *
 * One-time data migration: converts legacy transaction statuses to the
 * unified status model.
 *
 * Mapping:
 *   'success' → 'completed'
 *   'failed'  → 'cancelled'
 *
 * ⚠️ Run BEFORE deploying UI changes that depend on the new status model.
 * ⚠️ Idempotent — safe to run multiple times; already-migrated records are skipped.
 */
export default defineEventHandler(async (event) => {
  await requireServerRole(event, FINANCE_ROLES.owner)
  try {
    // One unit of work: every status change commits together (or none)
    return await getBillPaymentRepository().runInTransaction(async (repo) => {
      const allTxns = await repo.getTransactionsByDateRange('2000-01-01', '2099-12-31')

      let migratedCount = 0
      let skippedCount = 0

      for (const txn of allTxns) {
        const legacyStatus = txn.status as string

        if (legacyStatus === 'success') {
          await repo.updateTransaction(txn.id, { status: 'completed' })
          migratedCount++
        } else if (legacyStatus === 'failed') {
          await repo.updateTransaction(txn.id, { status: 'cancelled' })
          migratedCount++
        } else if (['completed', 'draft', 'on_hold', 'cancelled'].includes(legacyStatus)) {
          skippedCount++
        } else {
          // Unknown status — default to cancelled and note it
          await repo.updateTransaction(txn.id, {
            status: 'cancelled',
            statusNote: `Migrated from unknown status: ${legacyStatus}`,
          })
          migratedCount++
        }
      }

      return {
        success: true,
        message: `Migration complete. Migrated: ${migratedCount}, Skipped (already up-to-date): ${skippedCount}`,
        migratedCount,
        skippedCount,
        totalProcessed: allTxns.length,
      }
    })
  } catch (error: any) {
    if (error.statusCode) throw error
    throw createError({ statusCode: 500, message: `Migration failed: ${error.message}` })
  }
})
