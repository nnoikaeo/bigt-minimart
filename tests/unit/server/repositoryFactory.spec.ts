// @vitest-environment node
/**
 * server/utils/repositories.ts — DATA_BACKEND picks the implementation; JSON stays the default.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccessControlJsonRepository } from '~/server/repositories/access-control-json.repository'
import { AccessControlFirestoreRepository } from '~/server/repositories/access-control-firestore.repository'
import { SettingsJsonRepository } from '~/server/repositories/settings-json.repository'
import { SettingsFirestoreRepository } from '~/server/repositories/settings-firestore.repository'
import { moneyTransferJsonRepository } from '~/server/repositories/money-transfer-json.repository'
import { MoneyTransferFirestoreRepository } from '~/server/repositories/money-transfer-firestore.repository'
import { billPaymentJsonRepository } from '~/server/repositories/bill-payment-json.repository'
import { BillPaymentFirestoreRepository } from '~/server/repositories/bill-payment-firestore.repository'
import { salesJsonRepository } from '~/server/repositories/sales-json.repository'
import {
  getAccessControlRepository,
  getBillPaymentRepository,
  getDataBackend,
  getMoneyTransferRepository,
  getSalesRepository,
  getSettingsRepository,
  resetRepositoryCache,
} from '~/server/utils/repositories'

// Fails the test if anything loads the Admin SDK (it must stay lazy)
const adminLoaded = vi.fn()
vi.mock('~/server/utils/firebase-admin', () => {
  adminLoaded()
  return { adminDb: {}, adminAuth: {} }
})

afterEach(() => {
  vi.unstubAllEnvs()
  resetRepositoryCache()
  vi.restoreAllMocks()
})

describe('getDataBackend', () => {
  it('defaults to json', () => {
    vi.stubEnv('DATA_BACKEND', '')
    expect(getDataBackend()).toBe('json')
  })

  it('reads firestore (any case, trimmed)', () => {
    vi.stubEnv('DATA_BACKEND', ' Firestore ')
    expect(getDataBackend()).toBe('firestore')
  })

  it('throws on an unknown value instead of silently using JSON', () => {
    vi.stubEnv('DATA_BACKEND', 'firestor')
    expect(() => getDataBackend()).toThrow('Unknown DATA_BACKEND "firestor"')
  })
})

describe('getters', () => {
  it('json: JSON repositories, Admin SDK not loaded', () => {
    vi.stubEnv('DATA_BACKEND', 'json')
    expect(getAccessControlRepository()).toBeInstanceOf(AccessControlJsonRepository)
    expect(getSettingsRepository()).toBeInstanceOf(SettingsJsonRepository)
    expect(getMoneyTransferRepository()).toBe(moneyTransferJsonRepository)
    expect(getBillPaymentRepository()).toBe(billPaymentJsonRepository)
    expect(getSalesRepository()).toBe(salesJsonRepository)
    expect(adminLoaded).not.toHaveBeenCalled()
  })

  it('returns the same instance on each call', () => {
    expect(getAccessControlRepository()).toBe(getAccessControlRepository())
    expect(getSettingsRepository()).toBe(getSettingsRepository())
  })

  it('firestore: Access Control + Settings + MT + BP on Firestore; Admin SDK still loaded lazily', () => {
    vi.stubEnv('DATA_BACKEND', 'firestore')
    expect(getAccessControlRepository()).toBeInstanceOf(AccessControlFirestoreRepository)
    expect(getSettingsRepository()).toBeInstanceOf(SettingsFirestoreRepository)
    expect(getMoneyTransferRepository()).toBeInstanceOf(MoneyTransferFirestoreRepository)
    expect(getBillPaymentRepository()).toBeInstanceOf(BillPaymentFirestoreRepository)
    expect(getBillPaymentRepository()).toBe(getBillPaymentRepository())
    expect(adminLoaded).not.toHaveBeenCalled()
  })

  it('firestore: sales stays on JSON until PR 4, with one warning', () => {
    vi.stubEnv('DATA_BACKEND', 'firestore')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    expect(getSalesRepository()).toBe(salesJsonRepository)
    expect(getSalesRepository()).toBe(salesJsonRepository)
    expect(warn).toHaveBeenCalledTimes(1)
  })
})
