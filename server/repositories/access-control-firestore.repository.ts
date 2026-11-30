/**
 * Firestore implementation of IAccessControlRepository (firebase-admin — DATA_BACKEND=firestore).
 *
 * Collections (document id in braces):
 * - users/{uid}               User (+ sortOrder). The client also reads users/{uid} at login
 *                             (composables/useAuth.ts), so keep the field names.
 * - roles/{id}                Role (+ sortOrder)
 * - permissions/{id}          Permission (+ sortOrder)
 * - rolePermissions/{roleId}  RolePermission
 * - sidebarMenu/main          { menu: SidebarMenuGroup[] } — one document, so the order of
 *                             groups and pages is kept and an update is one transaction
 *
 * sortOrder keeps the order of the JSON files (set by seedAccessControl); it is never returned.
 */
import type { Auth } from 'firebase-admin/auth'
import type { Firestore } from 'firebase-admin/firestore'
import type {
  CreateUserInput,
  Permission,
  Role,
  RolePermission,
  UpdateUserInput,
  User,
} from '~/types/access-control'
import type { IAccessControlRepository, SidebarMenuGroup } from './access-control.repository'
import {
  SORT_FIELD,
  inFileOrder,
  resolveFirestore,
  stripSortField,
  withoutUndefined,
  type FirestoreSource,
} from './firestore-source'

export const ACCESS_CONTROL_COLLECTIONS = {
  users: 'users',
  roles: 'roles',
  permissions: 'permissions',
  rolePermissions: 'rolePermissions',
  sidebarMenu: 'sidebarMenu',
} as const

export const SIDEBAR_MENU_DOC = 'main'

const C = ACCESS_CONTROL_COLLECTIONS

export interface AccessControlFirestoreOptions {
  /** Firebase Auth. When given, updateUser disables / enables the account (best effort, like JSON) */
  auth?: () => Promise<Auth>
}

export class AccessControlFirestoreRepository implements IAccessControlRepository {
  constructor(private source: FirestoreSource, private options: AccessControlFirestoreOptions = {}) {}

  private db(): Promise<Firestore> {
    return resolveFirestore(this.source)
  }

  // =========================================================================
  // Users
  // =========================================================================

  async getAllUsers(): Promise<User[]> {
    const snap = await (await this.db()).collection(C.users).get()
    return inFileOrder<User>(snap.docs)
  }

  async getUserById(uid: string): Promise<User | null> {
    const snap = await (await this.db()).collection(C.users).doc(uid).get()
    return snap.exists ? stripSortField<User>(snap.data()!) : null
  }

  async createUser(input: CreateUserInput): Promise<User> {
    const db = await this.db()
    const now = Date.now()
    const newUser: User = {
      uid: `user-${now}`,
      email: input.email,
      displayName: input.displayName,
      roles: input.roles,
      primaryRole: input.primaryRole,
      isActive: true,
      createdAt: new Date(now).toISOString(),
      updatedAt: new Date(now).toISOString(),
    }

    await db.runTransaction(async (tx) => {
      const sameEmail = await tx.get(db.collection(C.users).where('email', '==', input.email).limit(1))
      if (!sameEmail.empty) throw new Error('Email already exists')
      // sortOrder = creation time, so new users come after the imported ones (JSON appends too)
      tx.create(db.collection(C.users).doc(newUser.uid), { ...newUser, [SORT_FIELD]: now })
    })

    return newUser
  }

  async updateUser(uid: string, input: UpdateUserInput): Promise<User> {
    const db = await this.db()
    const ref = db.collection(C.users).doc(uid)

    const updatedUser = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref)
      if (!snap.exists) throw new Error('User not found')
      const existing = stripSortField<User>(snap.data()!)

      const user: User = withoutUndefined({
        uid,
        email: input.email ?? existing.email,
        displayName: input.displayName ?? existing.displayName,
        roles: input.roles ?? existing.roles,
        primaryRole: input.primaryRole ?? existing.primaryRole,
        isActive: input.isActive !== undefined ? input.isActive : existing.isActive,
        createdAt: existing.createdAt,
        updatedAt: new Date().toISOString(),
      })
      // merge keeps sortOrder
      tx.set(ref, user, { merge: true })
      return user
    })

    // Hard disable/enable in Firebase Auth to block login at authentication level
    if (this.options.auth) {
      try {
        const auth = await this.options.auth()
        await auth.updateUser(uid, { disabled: !updatedUser.isActive })
      } catch (error) {
        console.error('[Repository] Failed to update Firebase Auth disabled state:', error)
        // best effort, same as the JSON repository
      }
    }

    return updatedUser
  }

  async deleteUser(uid: string): Promise<boolean> {
    const db = await this.db()
    const ref = db.collection(C.users).doc(uid)
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref)
      if (!snap.exists) throw new Error('User not found')
      tx.delete(ref)
    })
    return true
  }

  // =========================================================================
  // Roles + permissions
  // =========================================================================

  async getAllRoles(): Promise<Role[]> {
    const snap = await (await this.db()).collection(C.roles).get()
    return inFileOrder<Role>(snap.docs)
  }

  async getRoleById(roleId: string): Promise<Role | null> {
    const snap = await (await this.db()).collection(C.roles).doc(roleId).get()
    return snap.exists ? stripSortField<Role>(snap.data()!) : null
  }

  async getAllPermissions(): Promise<Permission[]> {
    const snap = await (await this.db()).collection(C.permissions).get()
    return inFileOrder<Permission>(snap.docs)
  }

  async getRolePermissions(roleId: string): Promise<RolePermission> {
    const snap = await (await this.db()).collection(C.rolePermissions).doc(roleId).get()
    if (!snap.exists) return { roleId, permissions: {} }
    return { roleId, permissions: (snap.data()!.permissions ?? {}) as Record<string, boolean> }
  }

  async updateRolePermissions(roleId: string, permissions: Record<string, boolean>): Promise<RolePermission> {
    const updated: RolePermission = { roleId, permissions }
    await (await this.db()).collection(C.rolePermissions).doc(roleId).set(updated)
    return updated
  }

  // =========================================================================
  // Sidebar menu
  // =========================================================================

  async getSidebarMenu(): Promise<SidebarMenuGroup[]> {
    const snap = await (await this.db()).collection(C.sidebarMenu).doc(SIDEBAR_MENU_DOC).get()
    return snap.exists ? ((snap.data()!.menu ?? []) as SidebarMenuGroup[]) : []
  }

  async updatePageRequiredRoles(pageKey: string, requiredRoles: string[] | null): Promise<void> {
    const db = await this.db()
    const ref = db.collection(C.sidebarMenu).doc(SIDEBAR_MENU_DOC)
    try {
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref)
        const menu = (snap.exists ? (snap.data()!.menu ?? []) : []) as SidebarMenuGroup[]
        const page = menu.flatMap(g => g.pages ?? []).find(p => p.pageKey === pageKey)
        if (!page) throw new Error(`Page ${pageKey} not found in sidebar menu`)
        page.requiredRoles = requiredRoles
        tx.set(ref, { menu }, { merge: true })
      })
    } catch (error) {
      // same message as the JSON repository
      throw new Error(`Failed to update sidebar menu: ${error instanceof Error ? error.message : 'Unknown error'}`)
    }
  }
}

/** The JSON files' content (public/data) to put into Firestore */
export interface AccessControlSeedData {
  users: User[]
  roles: Role[]
  permissions: Permission[]
  rolePermissions: RolePermission[]
  sidebarMenu: SidebarMenuGroup[]
}

/**
 * Write access-control data into Firestore, keeping the file order (sortOrder = index).
 * Idempotent: documents are overwritten by id; documents not in `data` are left alone.
 * Used by the contract tests now and by the seed script later (PR 5).
 */
export async function seedAccessControl(db: Firestore, data: AccessControlSeedData): Promise<void> {
  const batch = db.batch()
  data.users.forEach((u, i) =>
    batch.set(db.collection(C.users).doc(u.uid), withoutUndefined({ ...u, [SORT_FIELD]: i })))
  data.roles.forEach((r, i) =>
    batch.set(db.collection(C.roles).doc(r.id), withoutUndefined({ ...r, [SORT_FIELD]: i })))
  data.permissions.forEach((p, i) =>
    batch.set(db.collection(C.permissions).doc(p.id), withoutUndefined({ ...p, [SORT_FIELD]: i })))
  data.rolePermissions.forEach(rp =>
    batch.set(db.collection(C.rolePermissions).doc(rp.roleId), rp))
  batch.set(db.collection(C.sidebarMenu).doc(SIDEBAR_MENU_DOC), { menu: data.sidebarMenu })
  await batch.commit()
}
