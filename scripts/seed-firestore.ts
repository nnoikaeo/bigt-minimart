/**
 * Seed Firestore from public/data (launch plan PR 5, D5).
 *
 *   npm run seed:firestore -- --project <id> [--with-test-data] [--delete-test-data] [--yes]
 *
 *   (default)           configuration only: users + roles, permissions, role permissions,
 *                       sidebar menu, fee configs
 *   --with-test-data    also MT / BP / Daily Sales records from public/data (pre-launch test)
 *   --delete-test-data  first empty the MT / BP / Daily Sales collections (go-live: start clean)
 *   --yes               required for a real project (not needed on the emulator)
 *
 * Credentials (Admin SDK — security rules do not apply):
 *   - emulator: FIRESTORE_EMULATOR_HOST is set (e.g. inside `firebase emulators:exec`)
 *   - FIREBASE_SERVICE_ACCOUNT or firebase-service-account.json (its project must match --project)
 *   - otherwise Application Default Credentials (`gcloud auth application-default login`)
 *
 * Idempotent. ⚠️ It overwrites users / roles / permissions / sidebar / fee settings with the
 * public/data content, so do not run it on a project that is already in use.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { initializeApp, type AppOptions } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { resolveAdminAppConfig } from '../server/utils/firebase-admin-options'
import { deleteTestData, seedConfiguration, seedTestData, type SeedCounts } from '../server/repositories/seed'

function fail(message: string): never {
  console.error(`✗ ${message}`)
  process.exit(1)
}

const { values } = parseArgs({
  options: {
    'project': { type: 'string' },
    'with-test-data': { type: 'boolean', default: false },
    'delete-test-data': { type: 'boolean', default: false },
    'yes': { type: 'boolean', default: false },
    'data-dir': { type: 'string', default: 'public/data' },
  },
  strict: true,
})

const projectId = values.project
if (!projectId) fail('--project <id> is required (e.g. --project bigt-minimart)')

const onEmulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST)
if (!onEmulator && !values.yes) {
  fail(`this writes to the REAL Firestore of "${projectId}". Re-run with --yes if that is what you want.`)
}

function appOptions(): AppOptions {
  if (onEmulator) return { projectId }
  let options: AppOptions
  try {
    options = resolveAdminAppConfig(process.env, () => {
      try {
        return readFileSync(resolve('firebase-service-account.json'), 'utf-8')
      } catch {
        return null
      }
    }).options
  } catch {
    return { projectId } // Application Default Credentials
  }
  if (options.projectId && options.projectId !== projectId) {
    fail(`the service account key is for "${options.projectId}", not "${projectId}"`)
  }
  return { ...options, projectId }
}

function print(title: string, counts: SeedCounts) {
  console.log(title)
  for (const [name, n] of Object.entries(counts)) console.log(`  ${name.padEnd(18)} ${n}`)
}

const db = getFirestore(initializeApp(appOptions()))
const dataDir = resolve(values['data-dir'])

console.log(`Seeding project "${projectId}"${onEmulator ? ` (emulator ${process.env.FIRESTORE_EMULATOR_HOST})` : ''} from ${dataDir}`)

if (values['delete-test-data']) print('Deleted test data:', await deleteTestData(db))
print('Configuration:', await seedConfiguration(db, dataDir))
if (values['with-test-data']) print('Test data:', await seedTestData(db, dataDir))

console.log('✓ Done')
process.exit(0)
