/* eslint-disable */
// @ts-nocheck
/**
 * Launch plan PR 5 — auth fails closed: without Firebase Admin, the dev bypass (no token or
 * role check) is used only for local development. In production, with DATA_BACKEND=firestore,
 * or on Google Cloud, every request that needs login gets 503.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.stubGlobal('getRequestHeader', (event, name) => event.headers[name])
vi.stubGlobal('createError', ({ statusCode, message }) => Object.assign(new Error(message), { statusCode }))

const authedEvent = () => ({ headers: { authorization: 'Bearer token' }, context: {} })
const ENV_KEYS = ['NODE_ENV', 'DATA_BACKEND', 'K_SERVICE', 'FUNCTION_TARGET']

/** serverAuth with a firebase-admin module that throws on import (no credentials) */
async function loadWithoutAdmin() {
  vi.resetModules()
  vi.doMock('~/server/utils/firebase-admin', () => {
    throw new Error('Firebase Admin has no credentials')
  })
  vi.doMock('~/server/repositories/access-control-json.repository', () => ({ AccessControlJsonRepository: class {} }))
  return import('~/server/utils/serverAuth')
}

describe('serverAuth without Firebase Admin', () => {
  const saved: Record<string, string | undefined> = {}

  beforeEach(() => {
    for (const k of ENV_KEYS) saved[k] = process.env[k]
    for (const k of ENV_KEYS) delete process.env[k]
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete process.env[k]
      else process.env[k] = saved[k]
    }
    vi.restoreAllMocks()
  })

  it('local development (JSON backend): dev bypass with a placeholder user', async () => {
    process.env.NODE_ENV = 'development'
    const { requireServerRole, DEV_UNVERIFIED_UID } = await loadWithoutAdmin()
    const user = await requireServerRole(authedEvent(), ['owner'])
    expect(user.uid).toBe(DEV_UNVERIFIED_UID)
  })

  it('local development still needs the Authorization header (401)', async () => {
    process.env.NODE_ENV = 'development'
    const { requireServerAuth } = await loadWithoutAdmin()
    await expect(requireServerAuth({ headers: {}, context: {} })).rejects.toMatchObject({ statusCode: 401 })
  })

  it.each([
    ['NODE_ENV=production', { NODE_ENV: 'production' }],
    ['DATA_BACKEND=firestore', { NODE_ENV: 'development', DATA_BACKEND: 'firestore' }],
    ['Cloud Functions (K_SERVICE)', { NODE_ENV: 'development', K_SERVICE: 'nuxtserver' }],
    ['Cloud Functions (FUNCTION_TARGET)', { FUNCTION_TARGET: 'nuxtServer' }],
    ['unknown DATA_BACKEND', { NODE_ENV: 'development', DATA_BACKEND: 'mongo' }],
  ])('%s: 503, never the bypass', async (_label, env) => {
    Object.assign(process.env, env)
    const { requireServerAuth, requireServerRole, requireServerPermission } = await loadWithoutAdmin()
    await expect(requireServerAuth(authedEvent())).rejects.toMatchObject({ statusCode: 503 })
    await expect(requireServerRole(authedEvent(), ['owner'])).rejects.toMatchObject({ statusCode: 503 })
    await expect(requireServerPermission(authedEvent(), 'approve-sales')).rejects.toMatchObject({ statusCode: 503 })
  })

  it('isDevAuthBypassAllowed', async () => {
    const { isDevAuthBypassAllowed } = await loadWithoutAdmin()
    expect(isDevAuthBypassAllowed({ NODE_ENV: 'development' })).toBe(true)
    expect(isDevAuthBypassAllowed({ NODE_ENV: 'test' })).toBe(true)
    expect(isDevAuthBypassAllowed({ NODE_ENV: 'production' })).toBe(false)
    expect(isDevAuthBypassAllowed({ K_SERVICE: 'x' })).toBe(false)
  })
})
