// @vitest-environment node
/**
 * Contract tests: Access Control + Settings repositories behave the same on JSON and Firestore
 * (docs/DEVELOPMENT/PRODUCTION_LAUNCH_PLAN.md, PR 1).
 *
 * - JSON runs on every `npm test` (files in a temp folder).
 * - Firestore runs only when the emulator is up (FIRESTORE_EMULATOR_HOST is set):
 *   `npm run test:emulator`. Without it the Firestore suite is skipped.
 */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import type { Permission, Role, RolePermission, User } from '~/types/access-control'
import type { IAccessControlRepository, SidebarMenuGroup } from '~/server/repositories/access-control.repository'
import type { ISettingsRepository } from '~/server/repositories/settings.repository'
import { defaultBillPaymentFees, defaultMoneyTransferFees } from '~/server/repositories/settings.repository'
import { AccessControlJsonRepository } from '~/server/repositories/access-control-json.repository'
import { SettingsJsonRepository } from '~/server/repositories/settings-json.repository'
import {
  AccessControlFirestoreRepository,
  seedAccessControl,
  type AccessControlSeedData,
} from '~/server/repositories/access-control-firestore.repository'
import { SettingsFirestoreRepository } from '~/server/repositories/settings-firestore.repository'

// The JSON repo's updateUser syncs to Firestore + Firebase Auth (best effort) — keep that offline
vi.mock('~/server/utils/firebase-admin', () => ({
  adminDb: { collection: () => ({ doc: () => ({ update: async () => {} }) }) },
  adminAuth: { updateUser: async () => {} },
}))

// =========================================================================
// Fixtures
// =========================================================================

const USERS: User[] = [
  { uid: 'u-owner', email: 'owner@bigt.test', displayName: 'เจ้าของ ทดสอบ', roles: ['owner'], primaryRole: 'owner', isActive: true, createdAt: '2024-01-15T08:00:00Z', updatedAt: '2024-01-15T08:00:00Z' },
  { uid: 'a-manager', email: 'manager@bigt.test', displayName: 'ผู้จัดการ ทดสอบ', roles: ['manager', 'cashier'], primaryRole: 'manager', isActive: true, createdAt: '2024-01-16T08:00:00Z', updatedAt: '2024-01-16T08:00:00Z' },
  { uid: 'm-auditor', email: 'auditor@bigt.test', displayName: 'ผู้ตรวจ ทดสอบ', roles: ['auditor'], primaryRole: 'auditor', isActive: false, createdAt: '2024-01-17T08:00:00Z', updatedAt: '2024-01-17T08:00:00Z' },
]

// ids deliberately not in alphabetical order — the file order must be kept
const ROLES: Role[] = [
  { id: 'owner', name: 'เจ้าของ', description: 'ทุกอย่าง', createdAt: '2024-01-15T08:00:00Z' },
  { id: 'manager', name: 'ผู้จัดการ', description: 'จัดการร้าน', createdAt: '2024-01-15T08:00:00Z' },
  { id: 'auditor', name: 'ผู้ตรวจสอบ', description: 'ตรวจสอบ', createdAt: '2024-01-15T08:00:00Z' },
]

const PERMISSIONS: Permission[] = [
  { id: 'view-sales', name: 'ดูการขาย', description: '', category: 'sales', createdAt: '2024-01-15T08:00:00Z' },
  { id: 'edit-finance', name: 'แก้ไขการเงิน', description: '', category: 'finance', createdAt: '2024-01-15T08:00:00Z' },
  { id: 'manage-users', name: 'จัดการผู้ใช้', description: '', category: 'users', createdAt: '2024-01-15T08:00:00Z' },
]

const ROLE_PERMISSIONS: RolePermission[] = [
  { roleId: 'owner', permissions: { 'view-sales': true, 'edit-finance': true, 'manage-users': true } },
  { roleId: 'manager', permissions: { 'view-sales': true, 'edit-finance': true, 'manage-users': false } },
]

const SIDEBAR: SidebarMenuGroup[] = [
  {
    groupKey: 'dashboard', groupName: 'หน้าหลัก', icon: '📊',
    pages: [{ pageKey: 'dashboard', pageName: 'หน้าหลัก', route: '/', requiredRoles: null }],
  },
  {
    groupKey: 'daily-records', groupName: 'บันทึกรายวัน',
    pages: [
      { pageKey: 'money-transfer-service', pageName: 'บริการโอนเงิน', route: '/finance/money-transfer-history', routePrefixes: ['/finance/money-transfer-service'], requiredRoles: ['owner', 'manager'] },
      { pageKey: 'bill-payment-history', pageName: 'บริการรับชำระบิล', route: '/finance/bill-payment-history', requiredRoles: ['owner'] },
    ],
  },
]

const FIXTURE: AccessControlSeedData = {
  users: USERS,
  roles: ROLES,
  permissions: PERMISSIONS,
  rolePermissions: ROLE_PERMISSIONS,
  sidebarMenu: SIDEBAR,
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v))

// =========================================================================
// Backends
// =========================================================================

interface Repos {
  accessControl: IAccessControlRepository
  settings: ISettingsRepository
}

interface Backend {
  name: string
  enabled: boolean
  /** Fresh, empty store seeded with `data` */
  setup(data: AccessControlSeedData): Promise<Repos>
  teardown(): Promise<void>
  close(): Promise<void>
}

function jsonBackend(): Backend {
  let dir = ''
  return {
    name: 'JSON',
    enabled: true,
    async setup(data) {
      dir = await mkdtemp(join(tmpdir(), 'bigt-contract-'))
      const write = (file: string, content: unknown) =>
        writeFile(join(dir, file), JSON.stringify(content, null, 2), 'utf-8')
      await write('users.json', data.users)
      await write('roles.json', data.roles)
      await write('permissions.json', data.permissions)
      await write('role-permissions.json', data.rolePermissions)
      await write('sidebar-menu.json', { menu: data.sidebarMenu })
      return { accessControl: new AccessControlJsonRepository(dir), settings: new SettingsJsonRepository(dir) }
    },
    async teardown() {
      if (dir) await rm(dir, { recursive: true, force: true })
      dir = ''
    },
    async close() {},
  }
}

const EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST
const PROJECT_ID = process.env.GCLOUD_PROJECT || 'demo-bigt-minimart'

function firestoreBackend(): Backend {
  let app: App | null = null
  let db: Firestore | null = null

  async function clearEmulator() {
    const res = await fetch(
      `http://${EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/databases/(default)/documents`,
      { method: 'DELETE' },
    )
    if (!res.ok) throw new Error(`Could not clear the Firestore emulator: ${res.status}`)
  }

  return {
    name: 'Firestore (emulator)',
    enabled: Boolean(EMULATOR_HOST),
    async setup(data) {
      if (!db) {
        app = initializeApp({ projectId: PROJECT_ID }, `contract-${Date.now()}`)
        db = getFirestore(app)
      }
      await clearEmulator()
      await seedAccessControl(db, data)
      return { accessControl: new AccessControlFirestoreRepository(db), settings: new SettingsFirestoreRepository(db) }
    },
    async teardown() {
      await clearEmulator()
    },
    async close() {
      if (app) await deleteApp(app)
      app = null
      db = null
    },
  }
}

// =========================================================================
// Contract
// =========================================================================

for (const backend of [jsonBackend(), firestoreBackend()]) {
  describe.skipIf(!backend.enabled)(`Access Control + Settings contract — ${backend.name}`, () => {
    let repo: IAccessControlRepository
    let settings: ISettingsRepository

    beforeEach(async () => {
      ;({ accessControl: repo, settings } = await backend.setup(clone(FIXTURE)))
    })
    afterEach(() => backend.teardown())
    afterAll(() => backend.close())

    describe('users', () => {
      it('lists users in file order', async () => {
        expect(await repo.getAllUsers()).toEqual(USERS)
      })

      it('gets a user by uid, or null', async () => {
        expect(await repo.getUserById('a-manager')).toEqual(USERS[1])
        expect(await repo.getUserById('nobody')).toBeNull()
      })

      it('creates an active user, listed last', async () => {
        const created = await repo.createUser({
          email: 'cashier@bigt.test', displayName: 'แคชเชียร์ ใหม่', roles: ['cashier'], primaryRole: 'cashier',
        })
        expect(created).toMatchObject({
          email: 'cashier@bigt.test', displayName: 'แคชเชียร์ ใหม่', roles: ['cashier'], primaryRole: 'cashier', isActive: true,
        })
        expect(created.uid).toMatch(/^user-\d+$/)
        expect(typeof created.createdAt).toBe('string')

        const all = await repo.getAllUsers()
        expect(all).toHaveLength(USERS.length + 1)
        expect(all.at(-1)).toEqual(created)
        expect(await repo.getUserById(created.uid)).toEqual(created)
      })

      it('rejects a duplicate email', async () => {
        await expect(repo.createUser({
          email: 'owner@bigt.test', displayName: 'ซ้ำ', roles: ['cashier'], primaryRole: 'cashier',
        })).rejects.toThrow('Email already exists')
        expect(await repo.getAllUsers()).toHaveLength(USERS.length)
      })

      it('updates only the given fields and keeps createdAt', async () => {
        const updated = await repo.updateUser('a-manager', { displayName: 'ชื่อใหม่', isActive: false })
        expect(updated).toMatchObject({
          uid: 'a-manager',
          email: 'manager@bigt.test',
          displayName: 'ชื่อใหม่',
          roles: ['manager', 'cashier'],
          primaryRole: 'manager',
          isActive: false,
          createdAt: USERS[1]!.createdAt,
        })
        expect(updated.updatedAt).not.toBe(USERS[1]!.updatedAt)
        expect(await repo.getUserById('a-manager')).toEqual(updated)
        // order unchanged
        expect((await repo.getAllUsers()).map(u => u.uid)).toEqual(USERS.map(u => u.uid))
      })

      it('re-activates a user (isActive false → true)', async () => {
        const updated = await repo.updateUser('m-auditor', { isActive: true })
        expect(updated.isActive).toBe(true)
      })

      it('rejects updating an unknown user', async () => {
        await expect(repo.updateUser('nobody', { displayName: 'x' })).rejects.toThrow('User not found')
      })

      it('deletes a user', async () => {
        expect(await repo.deleteUser('u-owner')).toBe(true)
        expect(await repo.getUserById('u-owner')).toBeNull()
        expect((await repo.getAllUsers()).map(u => u.uid)).toEqual(['a-manager', 'm-auditor'])
      })

      it('rejects deleting an unknown user', async () => {
        await expect(repo.deleteUser('nobody')).rejects.toThrow('User not found')
      })
    })

    describe('roles + permissions', () => {
      it('lists roles and permissions in file order', async () => {
        expect(await repo.getAllRoles()).toEqual(ROLES)
        expect(await repo.getAllPermissions()).toEqual(PERMISSIONS)
      })

      it('gets a role by id, or null', async () => {
        expect(await repo.getRoleById('manager')).toEqual(ROLES[1])
        expect(await repo.getRoleById('nobody')).toBeNull()
      })

      it('gets role permissions, empty for a role without any', async () => {
        expect(await repo.getRolePermissions('manager')).toEqual(ROLE_PERMISSIONS[1])
        expect(await repo.getRolePermissions('auditor')).toEqual({ roleId: 'auditor', permissions: {} })
      })

      it('replaces the permissions of a role', async () => {
        const next = { 'view-sales': true }
        expect(await repo.updateRolePermissions('manager', next)).toEqual({ roleId: 'manager', permissions: next })
        expect(await repo.getRolePermissions('manager')).toEqual({ roleId: 'manager', permissions: next })
        expect(await repo.getRolePermissions('owner')).toEqual(ROLE_PERMISSIONS[0])
      })

      it('adds permissions for a role that had none', async () => {
        await repo.updateRolePermissions('auditor', { 'view-sales': true })
        expect(await repo.getRolePermissions('auditor')).toEqual({ roleId: 'auditor', permissions: { 'view-sales': true } })
      })
    })

    describe('sidebar menu', () => {
      it('returns the menu in order', async () => {
        expect(await repo.getSidebarMenu()).toEqual(SIDEBAR)
      })

      it('updates requiredRoles of one page only', async () => {
        await repo.updatePageRequiredRoles('bill-payment-history', ['owner', 'auditor'])
        const expected = clone(SIDEBAR)
        expected[1]!.pages[1]!.requiredRoles = ['owner', 'auditor']
        expect(await repo.getSidebarMenu()).toEqual(expected)
      })

      it('accepts null (every logged-in user)', async () => {
        await repo.updatePageRequiredRoles('money-transfer-service', null)
        const menu = await repo.getSidebarMenu()
        expect(menu[1]!.pages[0]!.requiredRoles).toBeNull()
        expect(menu[1]!.pages[0]!.routePrefixes).toEqual(['/finance/money-transfer-service'])
      })

      it('rejects an unknown page', async () => {
        await expect(repo.updatePageRequiredRoles('nope', ['owner']))
          .rejects.toThrow('Failed to update sidebar menu: Page nope not found in sidebar menu')
      })
    })

    describe('settings (fee configs)', () => {
      it('returns the defaults when nothing is saved', async () => {
        expect(await settings.getMoneyTransferFees()).toEqual(defaultMoneyTransferFees())
        expect(await settings.getBillPaymentFees()).toEqual(defaultBillPaymentFees())
      })

      it('saves and reads back the money-transfer fees', async () => {
        const config = { tiers: [{ id: 1, label: '1 – 5,000', minAmount: 1, maxAmount: 5000, fee: 15 }], updatedAt: '2026-11-30T10:00:00.000Z', updatedBy: 'Owner' }
        expect(await settings.saveMoneyTransferFees(config)).toEqual(config)
        expect(await settings.getMoneyTransferFees()).toEqual(config)
      })

      it('saves and reads back the bill-payment fees', async () => {
        const config = { ...defaultBillPaymentFees(), updatedAt: '2026-11-30T10:00:00.000Z', updatedBy: 'Owner' }
        config.billTypes.utility!.tiers[0]!.fee = 12
        expect(await settings.saveBillPaymentFees(config)).toEqual(config)
        expect(await settings.getBillPaymentFees()).toEqual(config)
        expect(await settings.getMoneyTransferFees()).toEqual(defaultMoneyTransferFees())
      })
    })

    describe('real configuration (public/data)', () => {
      it('round-trips users, roles, permissions, role permissions and sidebar menu', async () => {
        const read = async (file: string) =>
          JSON.parse(await readFile(join(process.cwd(), 'public', 'data', file), 'utf-8'))
        const real: AccessControlSeedData = {
          users: await read('users.json'),
          roles: await read('roles.json'),
          permissions: await read('permissions.json'),
          rolePermissions: await read('role-permissions.json'),
          sidebarMenu: (await read('sidebar-menu.json')).menu,
        }
        await backend.teardown()
        ;({ accessControl: repo } = await backend.setup(clone(real)))

        expect(await repo.getAllUsers()).toEqual(real.users)
        expect(await repo.getAllRoles()).toEqual(real.roles)
        expect(await repo.getAllPermissions()).toEqual(real.permissions)
        for (const rp of real.rolePermissions) {
          expect(await repo.getRolePermissions(rp.roleId)).toEqual(rp)
        }
        expect(await repo.getSidebarMenu()).toEqual(real.sidebarMenu)
      })
    })
  })
}
