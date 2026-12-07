/* eslint-disable */
// @ts-nocheck
/** Launch plan PR 5 — Admin SDK credentials: default credentials on Google Cloud, key only locally */
import { describe, it, expect, vi } from 'vitest'

vi.mock('firebase-admin/app', () => ({ cert: (key) => ({ certFor: key.project_id ?? key.projectId }) }))

const { resolveAdminAppConfig, isOnGoogleCloud } = await import('~/server/utils/firebase-admin-options')

const KEY = JSON.stringify({ project_id: 'bigt-minimart', client_email: 'x@y', private_key: 'k' })
const noFile = () => null

describe('resolveAdminAppConfig', () => {
  it('uses default credentials on Cloud Functions, even when a key is around', () => {
    const config = resolveAdminAppConfig({ K_SERVICE: 'nuxtserver', FIREBASE_SERVICE_ACCOUNT: KEY }, () => KEY)
    expect(config).toEqual({ source: 'cloud', options: {} })
    expect(resolveAdminAppConfig({ FUNCTION_TARGET: 'nuxtServer' }, noFile).source).toBe('cloud')
  })

  it('uses FIREBASE_SERVICE_ACCOUNT before the key file', () => {
    const config = resolveAdminAppConfig({ FIREBASE_SERVICE_ACCOUNT: KEY }, () => { throw new Error('should not read') })
    expect(config.source).toBe('env')
    expect(config.options).toEqual({ credential: { certFor: 'bigt-minimart' }, projectId: 'bigt-minimart' })
  })

  it('treats FIREBASE_SERVICE_ACCOUNT="{}" as not set and falls back to the key file', () => {
    const config = resolveAdminAppConfig({ FIREBASE_SERVICE_ACCOUNT: '{}' }, () => KEY)
    expect(config.source).toBe('key-file')
    expect(config.options.projectId).toBe('bigt-minimart')
  })

  it('uses no credentials on the emulator', () => {
    expect(resolveAdminAppConfig({ FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080', GCLOUD_PROJECT: 'demo-x' }, noFile))
      .toEqual({ source: 'emulator', options: { projectId: 'demo-x' } })
    expect(resolveAdminAppConfig({ FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099' }, noFile))
      .toEqual({ source: 'emulator', options: {} })
  })

  it('throws when there are no credentials at all', () => {
    expect(() => resolveAdminAppConfig({}, noFile)).toThrow(/no credentials/)
  })

  it('throws when a key has no project_id', () => {
    expect(() => resolveAdminAppConfig({ FIREBASE_SERVICE_ACCOUNT: '{"private_key":"k"}' }, noFile)).toThrow(/project_id/)
  })
})

describe('isOnGoogleCloud', () => {
  it('is true only when K_SERVICE or FUNCTION_TARGET is set', () => {
    expect(isOnGoogleCloud({})).toBe(false)
    expect(isOnGoogleCloud({ K_SERVICE: 'x' })).toBe(true)
    expect(isOnGoogleCloud({ FUNCTION_TARGET: 'x' })).toBe(true)
  })
})
