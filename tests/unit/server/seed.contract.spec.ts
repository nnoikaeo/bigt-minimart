// @vitest-environment node
/**
 * Seed script logic (server/repositories/seed.ts, used by `npm run seed:firestore`) on the
 * Firestore emulator — launch plan PR 5. Runs only with `npm run test:emulator`.
 *
 * Seeds public/data, reads it back through the Firestore repositories, seeds again
 * (idempotent), then deletes the test data and checks the configuration is kept.
 */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import { deleteTestData, seedConfiguration, seedTestData, TEST_DATA_COLLECTIONS } from '~/server/repositories/seed'
import { AccessControlFirestoreRepository } from '~/server/repositories/access-control-firestore.repository'
import { SettingsFirestoreRepository } from '~/server/repositories/settings-firestore.repository'
import { SalesFirestoreRepository } from '~/server/repositories/sales-firestore.repository'

const EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST
const PROJECT_ID = process.env.GCLOUD_PROJECT || 'demo-bigt-minimart'
const DATA_DIR = join(process.cwd(), 'public', 'data')

const read = async (file: string) => JSON.parse(await readFile(join(DATA_DIR, file), 'utf-8'))

async function clearEmulator() {
  const res = await fetch(
    `http://${EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`,
    { method: 'DELETE' },
  )
  if (!res.ok) throw new Error(`Could not clear the Firestore emulator: ${res.status}`)
}

async function countDocs(db: Firestore, collection: string) {
  return (await db.collection(collection).count().get()).data().count
}

describe.skipIf(!EMULATOR_HOST)('seed-firestore (emulator)', () => {
  let app: App
  let db: Firestore

  beforeAll(async () => {
    app = initializeApp({ projectId: PROJECT_ID }, `seed-contract-${Date.now()}`)
    db = getFirestore(app)
    await clearEmulator()
  })

  afterAll(async () => {
    await clearEmulator()
    await deleteApp(app)
  })

  it('seeds the configuration so the repositories read back public/data', async () => {
    const counts = await seedConfiguration(db, DATA_DIR)
    const users = await read('users.json')
    expect(counts.users).toBe(users.length)

    const accessControl = new AccessControlFirestoreRepository(db)
    expect(await accessControl.getAllUsers()).toEqual(users)
    expect(await accessControl.getAllRoles()).toEqual(await read('roles.json'))
    expect(await accessControl.getSidebarMenu()).toEqual((await read('sidebar-menu.json')).menu)

    const settings = new SettingsFirestoreRepository(db)
    expect(await settings.getMoneyTransferFees()).toEqual(await read('money-transfer-fee-config.json'))
    expect(await settings.getBillPaymentFees()).toEqual(await read('bill-payment-fee-config.json'))

    // configuration only: no records yet
    for (const name of TEST_DATA_COLLECTIONS) expect(await countDocs(db, name)).toBe(0)
  })

  it('seeds the test data on request', async () => {
    const counts = await seedTestData(db, DATA_DIR)
    expect(counts.mtTransactions).toBe((await read('money-transfer-transactions.json')).length)
    expect(counts.bpTransactions).toBe((await read('bill-payment-transactions.json')).length)
    for (const [name, n] of Object.entries(counts)) expect(await countDocs(db, name)).toBe(n)

    expect(await new SalesFirestoreRepository(db).getAll()).toEqual(await read('daily-sales.json'))
  })

  it('is idempotent: seeding again gives the same documents', async () => {
    const before = await Promise.all(TEST_DATA_COLLECTIONS.map(n => countDocs(db, n)))
    await seedConfiguration(db, DATA_DIR)
    await seedTestData(db, DATA_DIR)
    expect(await Promise.all(TEST_DATA_COLLECTIONS.map(n => countDocs(db, n)))).toEqual(before)
    expect(await countDocs(db, 'users')).toBe((await read('users.json')).length)
  })

  it('deletes the test data and keeps the configuration', async () => {
    const deleted = await deleteTestData(db)
    expect(deleted.dailySales).toBe((await read('daily-sales.json')).length)
    for (const name of TEST_DATA_COLLECTIONS) expect(await countDocs(db, name)).toBe(0)

    expect(await new AccessControlFirestoreRepository(db).getAllUsers()).toEqual(await read('users.json'))
    expect(await new SettingsFirestoreRepository(db).getMoneyTransferFees()).toEqual(await read('money-transfer-fee-config.json'))
  })
})
