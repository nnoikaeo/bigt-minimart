import type { H3Event } from 'h3'
import { getAccessControlRepository, getDataBackend } from '~/server/utils/repositories'
import { isOnGoogleCloud } from '~/server/utils/firebase-admin-options'
import { ROLES, type PermissionId, type RoleId } from '~/types/permissions'

export interface ServerAuthUser {
  uid: string
  email?: string
  name?: string
  /** Roles from users.json — undefined when users.json could not be read */
  roles?: string[]
  /** false when the account is deactivated or not in users.json */
  isActive?: boolean
}

/**
 * Who may change users, roles, role permissions, sidebar page access and fee settings:
 * the Owner only (those pages are owner-only in the sidebar menu). Launch plan PR 5.
 */
export const ADMIN_ROLES = [ROLES.OWNER] as const satisfies readonly RoleId[]

/** uid of the placeholder user when Firebase Admin is not configured (local dev) */
export const DEV_UNVERIFIED_UID = 'dev-unverified'

/**
 * The dev bypass (no token check, no role check) is allowed only for local development:
 * never when NODE_ENV is production, DATA_BACKEND is firestore, or the server runs on Google
 * Cloud. There a missing Admin SDK gives 503 instead (fail closed — launch plan PR 5).
 */
export function isDevAuthBypassAllowed(env: Record<string, string | undefined> = process.env): boolean {
  if (env.NODE_ENV === 'production') return false
  if (isOnGoogleCloud(env)) return false
  try {
    if (getDataBackend() === 'firestore') return false
  } catch {
    return false // unknown DATA_BACKEND — be safe
  }
  return true
}

// Cached once per server process — null means Firebase Admin is not configured (dev mode)
let _cached: { adminAuth: any } | null = null

async function loadAdminAuth(): Promise<any | null> {
  if (_cached !== null) return _cached.adminAuth
  try {
    // Dynamic import catches the synchronous throw from firebase-admin.ts when
    // firebase-service-account.json is missing (e.g., local dev without credentials).
    const mod = await import('~/server/utils/firebase-admin')
    _cached = { adminAuth: mod.adminAuth }
  } catch (error) {
    if (isDevAuthBypassAllowed()) {
      console.warn(
        '[serverAuth] Firebase Admin unavailable — service account not configured. ' +
        'Server-side token verification is DISABLED (local development only). ' +
        'Add firebase-service-account.json or set FIREBASE_SERVICE_ACCOUNT to enable.'
      )
    } else {
      console.error('[serverAuth] Firebase Admin unavailable — every request that needs login gets 503:', error)
    }
    _cached = { adminAuth: null }
  }
  return _cached.adminAuth
}

// Firebase accounts have no display name, so the name stored on records comes from the users
// list (users.json, or Firestore `users` when DATA_BACKEND=firestore), which is also the source of roles.
// undefined = the users list could not be read; null = the uid is not in it
async function findUser(uid: string) {
  try {
    return await getAccessControlRepository().getUserById(uid)
  } catch (error) {
    console.warn('[serverAuth] Could not read users.json for', uid, error)
    return undefined
  }
}

/**
 * Require server-side authentication for a Nuxt API event.
 *
 * Production (Firebase Admin configured):
 *   Verifies the Firebase ID token from `Authorization: Bearer <token>`.
 *   Throws 401 if missing or invalid.
 *   Sets `event.context.user` with the verified identity (name + roles from users.json).
 *
 * Development (no service account, `isDevAuthBypassAllowed()`):
 *   Logs a warning, still requires the Authorization header as a sanity check,
 *   and returns a placeholder user so local dev is not blocked.
 *   This bypass is removed automatically once a service account is configured.
 *
 * Anywhere else without Firebase Admin (production, DATA_BACKEND=firestore, Google Cloud):
 *   503 — fail closed, never the bypass.
 */
export async function requireServerAuth(event: H3Event): Promise<ServerAuthUser> {
  const adminAuth = await loadAdminAuth()

  const authHeader = getRequestHeader(event, 'authorization')
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null

  if (!adminAuth) {
    if (!isDevAuthBypassAllowed()) {
      throw createError({ statusCode: 503, message: 'ระบบตรวจสอบการเข้าสู่ระบบไม่พร้อมใช้งาน — ลองใหม่อีกครั้ง' })
    }
    // Dev bypass — still require the header so the client wires up auth correctly
    if (!token) {
      throw createError({ statusCode: 401, message: 'Authorization header required' })
    }
    const placeholder: ServerAuthUser = { uid: DEV_UNVERIFIED_UID, name: 'Dev User' }
    event.context.user = placeholder
    return placeholder
  }

  if (!token) {
    throw createError({ statusCode: 401, message: 'Authentication required' })
  }

  let decoded: any
  try {
    decoded = await adminAuth.verifyIdToken(token)
  } catch {
    throw createError({ statusCode: 401, message: 'Invalid or expired token' })
  }

  const record = await findUser(decoded.uid)
  const user: ServerAuthUser = {
    uid: decoded.uid,
    email: decoded.email,
    name: record?.displayName || decoded.name || decoded.email,
    roles: record === undefined ? undefined : (record?.roles ?? []),
    isActive: record === undefined ? undefined : record !== null && record.isActive !== false,
  }
  event.context.user = user
  return user
}

const ROLE_LABELS: Record<string, string> = {
  owner: 'เจ้าของร้าน',
  manager: 'ผู้จัดการ',
  assistant_manager: 'ผู้ช่วยผู้จัดการ',
  auditor: 'ผู้ตรวจสอบ',
  cashier: 'แคชเชียร์',
}

/**
 * requireServerAuth + the user must have at least one of `allowedRoles` (roles from users.json).
 * 403 (Thai message) when the user has none of them, is not in users.json, or is deactivated;
 * 503 when users.json cannot be read. The dev bypass (no Firebase Admin) skips the role check.
 */
export async function requireServerRole(
  event: H3Event,
  allowedRoles: readonly RoleId[]
): Promise<ServerAuthUser> {
  const user = await requireServerAuth(event)

  if (user.uid === DEV_UNVERIFIED_UID) {
    console.warn('[serverAuth] Dev bypass — role check skipped:', allowedRoles.join(', '))
    return user
  }

  if (user.roles === undefined) {
    throw createError({ statusCode: 503, message: 'ตรวจสอบสิทธิ์ผู้ใช้ไม่ได้ในขณะนี้ — ลองใหม่อีกครั้ง' })
  }

  const hasRole = user.roles.some(r => (allowedRoles as readonly string[]).includes(r))
  if (!user.isActive || !hasRole) {
    const allowed = allowedRoles.map(r => ROLE_LABELS[r] ?? r).join(' / ')
    throw createError({ statusCode: 403, message: `ไม่มีสิทธิ์ทำรายการนี้ — ต้องเป็น ${allowed}` })
  }
  return user
}

/**
 * requireServerAuth + one of the user's roles must grant `permission` in the role permissions
 * the Owner manages on /admin/access-control (role-permissions.json, or Firestore
 * `rolePermissions`) — the same data the UI uses for `can(...)`. Used by Daily Sales.
 * 403 when no role grants it (or the user is not in the users list / deactivated);
 * 503 when the users list or the role permissions cannot be read. The dev bypass skips the check.
 */
export async function requireServerPermission(event: H3Event, permission: PermissionId): Promise<ServerAuthUser> {
  const user = await requireServerAuth(event)

  if (user.uid === DEV_UNVERIFIED_UID) {
    console.warn('[serverAuth] Dev bypass — permission check skipped:', permission)
    return user
  }

  if (user.roles === undefined) {
    throw createError({ statusCode: 503, message: 'ตรวจสอบสิทธิ์ผู้ใช้ไม่ได้ในขณะนี้ — ลองใหม่อีกครั้ง' })
  }

  let granted = false
  if (user.isActive) {
    try {
      const repo = getAccessControlRepository()
      for (const role of user.roles) {
        const { permissions } = await repo.getRolePermissions(role)
        if (permissions[permission] === true) {
          granted = true
          break
        }
      }
    } catch (error) {
      console.warn('[serverAuth] Could not read role permissions for', user.uid, error)
      throw createError({ statusCode: 503, message: 'ตรวจสอบสิทธิ์ผู้ใช้ไม่ได้ในขณะนี้ — ลองใหม่อีกครั้ง' })
    }
  }

  if (!granted) {
    throw createError({ statusCode: 403, message: `ไม่มีสิทธิ์ทำรายการนี้ (${permission})` })
  }
  return user
}
