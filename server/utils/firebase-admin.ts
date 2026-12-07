/**
 * Firebase Admin SDK (server only). Credentials: see firebase-admin-options.ts — default
 * credentials on Google Cloud, the JSON key only for local development.
 *
 * Importing this module throws when no credentials are found; callers import it lazily
 * (server/utils/repositories.ts, server/utils/serverAuth.ts).
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { initializeApp, getApps } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { resolveAdminAppConfig } from './firebase-admin-options'

function readKeyFile(): string | null {
  try {
    return readFileSync(resolve('firebase-service-account.json'), 'utf-8')
  } catch {
    return null
  }
}

if (!getApps().length) {
  const { source, options } = resolveAdminAppConfig(process.env, readKeyFile)
  initializeApp(options)
  console.info(`[firebase-admin] initialised (credentials: ${source})`)
}

export const adminAuth = getAuth()
export const adminDb = getFirestore()
