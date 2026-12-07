// @vitest-environment node
/**
 * firestore.rules on the emulator — launch plan PR 5. Runs only with `npm run test:emulator`
 * (the emulator loads firestore.rules from firebase.json).
 *
 * Browsers get no access, except a signed-in user reading their own users/{uid}
 * (composables/useAuth.ts at login). Requests go through the REST API as a browser would:
 * no token, or an unsigned ID token (the emulator accepts those, like @firebase/rules-unit-testing).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST
const PROJECT_ID = process.env.GCLOUD_PROJECT || 'demo-bigt-minimart'
const BASE = `http://${EMULATOR_HOST}/v1/projects/${PROJECT_ID}/databases/(default)/documents`

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')

/** Unsigned Firebase ID token for `uid` (emulator only) */
function idToken(uid: string) {
  const now = Math.floor(Date.now() / 1000)
  return [
    b64({ alg: 'none', typ: 'JWT' }),
    b64({
      iss: `https://securetoken.google.com/${PROJECT_ID}`,
      aud: PROJECT_ID,
      iat: now, exp: now + 3600, auth_time: now,
      sub: uid, user_id: uid,
      firebase: { sign_in_provider: 'password', identities: {} },
    }),
    '',
  ].join('.')
}

type As = 'admin' | 'anonymous' | string

function headers(as: As): Record<string, string> {
  if (as === 'admin') return { Authorization: 'Bearer owner' } // emulator: bypasses rules
  if (as === 'anonymous') return {}
  return { Authorization: `Bearer ${idToken(as)}` }
}

const get = (path: string, as: As) => fetch(`${BASE}/${path}`, { headers: headers(as) })

const write = (path: string, as: As) =>
  fetch(`${BASE}/${path}`, {
    method: 'PATCH',
    headers: { ...headers(as), 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { roles: { arrayValue: { values: [{ stringValue: 'owner' }] } } } }),
  })

async function clearEmulator() {
  await fetch(`http://${EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`, { method: 'DELETE' })
}

describe.skipIf(!EMULATOR_HOST)('firestore.rules (emulator)', () => {
  beforeAll(async () => {
    await clearEmulator()
    for (const path of ['users/u1', 'users/u2', 'mtSummaries/2026-12-01', 'settings/moneyTransferFees']) {
      const res = await write(path, 'admin')
      expect(res.ok, `seed ${path}`).toBe(true)
    }
  })

  afterAll(clearEmulator)

  it('a signed-in user can read their own users/{uid}', async () => {
    expect((await get('users/u1', 'u1')).status).toBe(200)
  })

  it("a signed-in user cannot read someone else's user document", async () => {
    expect((await get('users/u2', 'u1')).status).toBe(403)
  })

  it('a user cannot write their own user document (no self-granted roles)', async () => {
    expect((await write('users/u1', 'u1')).status).toBe(403)
  })

  it('anonymous requests are denied', async () => {
    expect((await get('users/u1', 'anonymous')).status).toBe(403)
    expect((await get('mtSummaries/2026-12-01', 'anonymous')).status).toBe(403)
  })

  it('signed-in users cannot read or write any other collection', async () => {
    expect((await get('mtSummaries/2026-12-01', 'u1')).status).toBe(403)
    expect((await get('settings/moneyTransferFees', 'u1')).status).toBe(403)
    expect((await write('mtSummaries/2026-12-01', 'u1')).status).toBe(403)
    expect((await write('dailySales/x', 'u1')).status).toBe(403)
  })
})
