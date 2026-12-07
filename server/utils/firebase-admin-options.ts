/**
 * Which credentials the Admin SDK uses (server/utils/firebase-admin.ts), in this order:
 *
 * 1. `cloud`        — running on Google Cloud (Cloud Functions / Cloud Run set K_SERVICE or
 *                     FUNCTION_TARGET): `initializeApp()` with the function's default credentials.
 *                     No key file is deployed.
 * 2. `env`          — FIREBASE_SERVICE_ACCOUNT holds the key JSON (local dev / scripts).
 * 3. `key-file`     — firebase-service-account.json in the project root (local dev, git-ignored).
 * 4. `emulator`     — FIRESTORE_EMULATOR_HOST or FIREBASE_AUTH_EMULATOR_HOST is set: no credentials,
 *                     project id from GCLOUD_PROJECT (set by `firebase emulators:*`).
 *
 * Nothing found → throws. serverAuth then refuses every request (503) unless the dev bypass is
 * allowed (see `isDevAuthBypassAllowed` in serverAuth.ts).
 */
import { cert, type AppOptions, type ServiceAccount } from 'firebase-admin/app'

export type AdminCredentialSource = 'cloud' | 'env' | 'key-file' | 'emulator'

export interface AdminAppConfig {
  source: AdminCredentialSource
  options: AppOptions
}

type Env = Record<string, string | undefined>

/** true on Cloud Functions (2nd gen = Cloud Run) */
export function isOnGoogleCloud(env: Env = process.env): boolean {
  return Boolean(env.K_SERVICE || env.FUNCTION_TARGET)
}

/**
 * @param readKeyFile returns the key file's text, or null when there is no file
 */
export function resolveAdminAppConfig(env: Env, readKeyFile: () => string | null): AdminAppConfig {
  if (isOnGoogleCloud(env)) {
    return { source: 'cloud', options: {} }
  }

  const fromEnv = env.FIREBASE_SERVICE_ACCOUNT?.trim()
  if (fromEnv && fromEnv !== '{}') {
    return { source: 'env', options: keyOptions(JSON.parse(fromEnv), 'FIREBASE_SERVICE_ACCOUNT') }
  }

  const fileText = readKeyFile()
  if (fileText !== null) {
    return { source: 'key-file', options: keyOptions(JSON.parse(fileText), 'firebase-service-account.json') }
  }

  if (env.FIRESTORE_EMULATOR_HOST || env.FIREBASE_AUTH_EMULATOR_HOST) {
    const projectId = env.GCLOUD_PROJECT || env.FIREBASE_PROJECT_ID
    return { source: 'emulator', options: projectId ? { projectId } : {} }
  }

  throw new Error(
    'Firebase Admin has no credentials: add firebase-service-account.json or set FIREBASE_SERVICE_ACCOUNT ' +
    '(local), run on Google Cloud, or point FIRESTORE_EMULATOR_HOST at the emulator.',
  )
}

function keyOptions(key: ServiceAccount & { project_id?: string }, from: string): AppOptions {
  const projectId = key.projectId ?? key.project_id
  if (!projectId) throw new Error(`${from} has no project_id`)
  return { credential: cert(key), projectId }
}
