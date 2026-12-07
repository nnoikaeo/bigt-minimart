/**
 * Repository factory — API routes get their data layer from here, never by importing a
 * repository singleton (docs/DEVELOPMENT/PRODUCTION_LAUNCH_PLAN.md, PR 1).
 *
 * DATA_BACKEND (env, read on each call):
 * - `json` (default) — public/data/*.json, local development
 * - `firestore`      — Firestore through firebase-admin (deployed environments, emulator)
 *
 * Firestore is implemented for Access Control, Settings, Money Transfer and Bill Payment.
 * Daily Sales still uses JSON in both modes until PR 4 (a warning is logged once).
 *
 * The Admin SDK (server/utils/firebase-admin.ts) is imported only on the first Firestore call,
 * so DATA_BACKEND=json behaves exactly as before.
 */
import type { Auth } from 'firebase-admin/auth'
import type { Firestore } from 'firebase-admin/firestore'
import type { IAccessControlRepository } from '~/server/repositories/access-control.repository'
import { AccessControlJsonRepository } from '~/server/repositories/access-control-json.repository'
import { AccessControlFirestoreRepository } from '~/server/repositories/access-control-firestore.repository'
import type { ISettingsRepository } from '~/server/repositories/settings.repository'
import { SettingsJsonRepository } from '~/server/repositories/settings-json.repository'
import { SettingsFirestoreRepository } from '~/server/repositories/settings-firestore.repository'
import { moneyTransferJsonRepository } from '~/server/repositories/money-transfer-json.repository'
import { MoneyTransferFirestoreRepository } from '~/server/repositories/money-transfer-firestore.repository'
import type { IMoneyTransferRepository } from '~/types/repositories'
import { billPaymentJsonRepository } from '~/server/repositories/bill-payment-json.repository'
import { BillPaymentFirestoreRepository } from '~/server/repositories/bill-payment-firestore.repository'
import type { IBillPaymentRepository } from '~/types/bill-payment'
import { salesJsonRepository } from '~/server/repositories/sales-json.repository'

export type DataBackend = 'json' | 'firestore'

const BACKENDS: readonly DataBackend[] = ['json', 'firestore']

/** DATA_BACKEND, default `json`. An unknown value throws, so a typo never silently picks JSON. */
export function getDataBackend(): DataBackend {
  const raw = (process.env.DATA_BACKEND ?? '').trim().toLowerCase()
  if (raw === '') return 'json'
  if ((BACKENDS as readonly string[]).includes(raw)) return raw as DataBackend
  throw new Error(`Unknown DATA_BACKEND "${process.env.DATA_BACKEND}" — use one of: ${BACKENDS.join(', ')}`)
}

async function adminDb(): Promise<Firestore> {
  return (await import('~/server/utils/firebase-admin')).adminDb
}

async function adminAuth(): Promise<Auth> {
  return (await import('~/server/utils/firebase-admin')).adminAuth
}

// One instance per backend per server process
const cache: Partial<Record<string, unknown>> = {}

function once<T>(key: string, create: () => T): T {
  if (!(key in cache)) cache[key] = create()
  return cache[key] as T
}

/** Tests only: forget the cached instances */
export function resetRepositoryCache(): void {
  for (const key of Object.keys(cache)) delete cache[key]
  warned.clear()
}

const warned = new Set<string>()

/** Domains not on Firestore yet keep using JSON; say so once per process */
function jsonUntilMigrated<T>(domain: string, pr: string, repo: T): T {
  if (getDataBackend() === 'firestore' && !warned.has(domain)) {
    warned.add(domain)
    console.warn(`[repositories] DATA_BACKEND=firestore: ${domain} still uses JSON files until ${pr}`)
  }
  return repo
}

// =========================================================================
// Getters
// =========================================================================

export function getAccessControlRepository(): IAccessControlRepository {
  return getDataBackend() === 'firestore'
    ? once('access-control:firestore', () => new AccessControlFirestoreRepository(adminDb, { auth: adminAuth }))
    : once('access-control:json', () => new AccessControlJsonRepository())
}

export function getSettingsRepository(): ISettingsRepository {
  return getDataBackend() === 'firestore'
    ? once('settings:firestore', () => new SettingsFirestoreRepository(adminDb))
    : once('settings:json', () => new SettingsJsonRepository())
}

export function getMoneyTransferRepository(): IMoneyTransferRepository {
  return getDataBackend() === 'firestore'
    ? once('money-transfer:firestore', () => new MoneyTransferFirestoreRepository(adminDb))
    : moneyTransferJsonRepository
}

export function getBillPaymentRepository(): IBillPaymentRepository {
  return getDataBackend() === 'firestore'
    ? once('bill-payment:firestore', () => new BillPaymentFirestoreRepository(adminDb))
    : billPaymentJsonRepository
}

export function getSalesRepository(): typeof salesJsonRepository {
  return jsonUntilMigrated('Daily Sales', 'PR 4', salesJsonRepository)
}
