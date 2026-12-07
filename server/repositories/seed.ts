/**
 * Put public/data/*.json into Firestore — used by `npm run seed:firestore`
 * (scripts/seed-firestore.ts) and the seed contract test. Launch plan PR 5, D5.
 *
 * - Configuration: users, roles, permissions, role permissions, sidebar menu, both fee configs.
 * - Test data (only when asked): Money Transfer, Bill Payment, Daily Sales.
 * - `deleteTestData` empties the MT / BP / Daily Sales collections (go-live: start clean).
 *
 * Idempotent: documents are written by id, so running it twice gives the same result.
 * ⚠️ Seeding configuration overwrites what the Owner changed on /admin/access-control and
 * the fee settings since the last seed — only run it on a project that is not live yet.
 *
 * Only relative value imports here: the script runs outside Nuxt (tsx), where `~/` is not set up.
 */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Firestore } from 'firebase-admin/firestore'
import { seedAccessControl, type AccessControlSeedData } from './access-control-firestore.repository'
import { SettingsFirestoreRepository } from './settings-firestore.repository'
import type { BillPaymentFeeConfig, MoneyTransferFeeConfig } from './settings.repository'
import { MONEY_TRANSFER_COLLECTIONS, seedMoneyTransfer } from './money-transfer-firestore.repository'
import { BILL_PAYMENT_COLLECTIONS, seedBillPayment } from './bill-payment-firestore.repository'
import { SALES_COLLECTION, seedSales } from './sales-firestore.repository'

/** Collections that hold day-to-day records (not configuration) */
export const TEST_DATA_COLLECTIONS: readonly string[] = [
  ...Object.values(MONEY_TRANSFER_COLLECTIONS),
  ...Object.values(BILL_PAYMENT_COLLECTIONS),
  SALES_COLLECTION,
]

export interface SeedCounts {
  [collection: string]: number
}

async function readJson<T>(dataDir: string, file: string): Promise<T> {
  return JSON.parse(await readFile(join(dataDir, file), 'utf-8')) as T
}

/** Users, roles, permissions, role permissions, sidebar menu and the two fee configs */
export async function seedConfiguration(db: Firestore, dataDir: string): Promise<SeedCounts> {
  const data: AccessControlSeedData = {
    users: await readJson(dataDir, 'users.json'),
    roles: await readJson(dataDir, 'roles.json'),
    permissions: await readJson(dataDir, 'permissions.json'),
    rolePermissions: await readJson(dataDir, 'role-permissions.json'),
    sidebarMenu: (await readJson<{ menu: AccessControlSeedData['sidebarMenu'] }>(dataDir, 'sidebar-menu.json')).menu,
  }
  await seedAccessControl(db, data)

  const settings = new SettingsFirestoreRepository(db)
  await settings.saveMoneyTransferFees(await readJson<MoneyTransferFeeConfig>(dataDir, 'money-transfer-fee-config.json'))
  await settings.saveBillPaymentFees(await readJson<BillPaymentFeeConfig>(dataDir, 'bill-payment-fee-config.json'))

  return {
    users: data.users.length,
    roles: data.roles.length,
    permissions: data.permissions.length,
    rolePermissions: data.rolePermissions.length,
    sidebarMenu: 1,
    settings: 2,
  }
}

/** Money Transfer, Bill Payment and Daily Sales records (manual-test data) */
export async function seedTestData(db: Firestore, dataDir: string): Promise<SeedCounts> {
  const mt = {
    transactions: await readJson<any[]>(dataDir, 'money-transfer-transactions.json'),
    summaries: await readJson<any[]>(dataDir, 'money-transfer-summaries.json'),
    balances: await readJson<any[]>(dataDir, 'money-transfer-balances.json'),
    favorites: await readJson<any[]>(dataDir, 'money-transfer-favorites.json'),
  }
  const bp = {
    transactions: await readJson<any[]>(dataDir, 'bill-payment-transactions.json'),
    summaries: await readJson<any[]>(dataDir, 'bill-payment-summaries.json'),
    balances: await readJson<any[]>(dataDir, 'bill-payment-balances.json'),
    favorites: await readJson<any[]>(dataDir, 'bill-payment-favorites.json'),
  }
  const sales = await readJson<any[]>(dataDir, 'daily-sales.json')

  await seedMoneyTransfer(db, mt)
  await seedBillPayment(db, bp)
  await seedSales(db, sales)

  return {
    [MONEY_TRANSFER_COLLECTIONS.transactions]: mt.transactions.length,
    [MONEY_TRANSFER_COLLECTIONS.summaries]: mt.summaries.length,
    [MONEY_TRANSFER_COLLECTIONS.balances]: mt.balances.length,
    [MONEY_TRANSFER_COLLECTIONS.favorites]: mt.favorites.length,
    [BILL_PAYMENT_COLLECTIONS.transactions]: bp.transactions.length,
    [BILL_PAYMENT_COLLECTIONS.summaries]: bp.summaries.length,
    [BILL_PAYMENT_COLLECTIONS.balances]: bp.balances.length,
    [BILL_PAYMENT_COLLECTIONS.favorites]: bp.favorites.length,
    [SALES_COLLECTION]: sales.length,
  }
}

/** Delete every document in the MT / BP / Daily Sales collections; returns how many per collection */
export async function deleteTestData(db: Firestore): Promise<SeedCounts> {
  const counts: SeedCounts = {}
  for (const name of TEST_DATA_COLLECTIONS) {
    const refs = (await db.collection(name).listDocuments())
    for (let i = 0; i < refs.length; i += 400) {
      const batch = db.batch()
      for (const ref of refs.slice(i, i + 400)) batch.delete(ref)
      await batch.commit()
    }
    counts[name] = refs.length
  }
  return counts
}
