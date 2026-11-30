/**
 * JSON Repository Implementation for Access Control
 * 
 * Implements the IAccessControlRepository interface using JSON files
 * for data persistence. This is a temporary solution that will be
 * replaced with Firestore in the future.
 * 
 * File Structure:
 * - public/data/users.json - User accounts
 * - public/data/roles.json - Role definitions
 * - public/data/permissions.json - Permission definitions
 * - public/data/role-permissions.json - Role-Permission mappings
 */

import { promises as fs } from 'fs'
import { join } from 'path'
import type {
  User,
  CreateUserInput,
  UpdateUserInput,
  Role,
  Permission,
  RolePermission,
} from '~/types/access-control'
import type { IAccessControlRepository, SidebarMenuGroup } from './access-control.repository'

// Global file lock to prevent concurrent writes to sidebar-menu.json
let sidebarMenuWriteLock: Promise<void> = Promise.resolve()

export class AccessControlJsonRepository implements IAccessControlRepository {
  private usersPath: string
  private rolesPath: string
  private permissionsPath: string
  private rolePermissionsPath: string
  private sidebarMenuPath: string

  /** @param basePath folder with the JSON files (default `public/data`; tests pass a temp folder) */
  constructor(basePath: string = join(process.cwd(), 'public/data')) {
    this.usersPath = join(basePath, 'users.json')
    this.rolesPath = join(basePath, 'roles.json')
    this.permissionsPath = join(basePath, 'permissions.json')
    this.rolePermissionsPath = join(basePath, 'role-permissions.json')
    this.sidebarMenuPath = join(basePath, 'sidebar-menu.json')
  }

  // =========================================================================
  // Helper Methods
  // =========================================================================

  private async readFile<T>(filePath: string): Promise<T[]> {
    try {
      const content = await fs.readFile(filePath, 'utf-8')
      return JSON.parse(content) as T[]
    } catch (error) {
      console.error(`Failed to read ${filePath}:`, error)
      return []
    }
  }

  private async writeFile<T>(filePath: string, data: T[]): Promise<void> {
    try {
      await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf-8')
    } catch (error) {
      console.error(`Failed to write to ${filePath}:`, error)
      throw new Error(`Failed to save data to ${filePath}`)
    }
  }

  // =========================================================================
  // Users Operations
  // =========================================================================

  async getAllUsers(): Promise<User[]> {
    return await this.readFile<User>(this.usersPath)
  }

  async getUserById(uid: string): Promise<User | null> {
    const users = await this.getAllUsers()
    return users.find((u) => u.uid === uid) || null
  }

  async createUser(input: CreateUserInput): Promise<User> {
    const users = await this.getAllUsers()

    // Check if email already exists
    if (users.some((u) => u.email === input.email)) {
      throw new Error('Email already exists')
    }

    const newUser: User = {
      uid: `user-${Date.now()}`,
      email: input.email,
      displayName: input.displayName,
      roles: input.roles,
      primaryRole: input.primaryRole,
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }

    users.push(newUser)
    await this.writeFile(this.usersPath, users)

    return newUser
  }

  async updateUser(uid: string, input: UpdateUserInput): Promise<User> {
    const users = await this.getAllUsers()
    const index = users.findIndex((u) => u.uid === uid)

    if (index === -1) {
      throw new Error('User not found')
    }

    const existingUser = users[index]!
    
    const updatedUser: User = {
      uid: uid,
      email: input.email ?? existingUser.email,
      displayName: input.displayName ?? existingUser.displayName,
      roles: input.roles ?? existingUser.roles,
      primaryRole: input.primaryRole ?? existingUser.primaryRole,
      isActive: input.isActive !== undefined ? input.isActive : existingUser.isActive,
      createdAt: existingUser.createdAt,
      updatedAt: new Date().toISOString(),
    }

    users[index] = updatedUser
    await this.writeFile(this.usersPath, users)

    // Sync auth-relevant fields to Firestore so login can enforce isActive.
    // firebase-admin is imported here (not at the top) so this repository loads without a
    // service account; when it is missing, both syncs below fail and are logged (best effort).
    try {
      const { adminDb } = await import('~/server/utils/firebase-admin')
      await adminDb.collection('users').doc(uid).update({
        isActive: updatedUser.isActive,
        displayName: updatedUser.displayName,
        roles: updatedUser.roles,
        primaryRole: updatedUser.primaryRole,
        updatedAt: updatedUser.updatedAt,
      })
    } catch (error) {
      console.error('[Repository] Failed to sync user to Firestore:', error)
      // ไม่ throw — JSON บันทึกแล้ว Firestore sync เป็น best-effort
    }

    // Hard disable/enable in Firebase Auth to block login at authentication level
    try {
      const { adminAuth } = await import('~/server/utils/firebase-admin')
      await adminAuth.updateUser(uid, { disabled: !updatedUser.isActive })
      console.log(`[Repository] Firebase Auth ${updatedUser.isActive ? 'enabled' : 'disabled'} for UID:`, uid)
    } catch (error) {
      console.error('[Repository] Failed to update Firebase Auth disabled state:', error)
      // ไม่ throw — best-effort เช่นกัน
    }

    return updatedUser
  }

  async deleteUser(uid: string): Promise<boolean> {
    const users = await this.getAllUsers()
    const filteredUsers = users.filter((u) => u.uid !== uid)

    if (filteredUsers.length === users.length) {
      throw new Error('User not found')
    }

    await this.writeFile(this.usersPath, filteredUsers)
    return true
  }

  // =========================================================================
  // Roles Operations
  // =========================================================================

  async getAllRoles(): Promise<Role[]> {
    return await this.readFile<Role>(this.rolesPath)
  }

  async getRoleById(roleId: string): Promise<Role | null> {
    const roles = await this.getAllRoles()
    return roles.find((r) => r.id === roleId) || null
  }

  // =========================================================================
  // Permissions Operations
  // =========================================================================

  async getAllPermissions(): Promise<Permission[]> {
    return await this.readFile<Permission>(this.permissionsPath)
  }

  async getRolePermissions(roleId: string): Promise<RolePermission> {
    const rolePermissions = await this.readFile<RolePermission>(this.rolePermissionsPath)
    const found = rolePermissions.find((rp) => rp.roleId === roleId)

    if (!found) {
      // Return empty permissions if not found
      return {
        roleId,
        permissions: {},
      }
    }

    return found
  }

  async updateRolePermissions(roleId: string, permissions: Record<string, boolean>): Promise<RolePermission> {
    const rolePermissions = await this.readFile<RolePermission>(this.rolePermissionsPath)
    const index = rolePermissions.findIndex((rp) => rp.roleId === roleId)

    const updated: RolePermission = {
      roleId,
      permissions,
    }

    if (index === -1) {
      rolePermissions.push(updated)
    } else {
      rolePermissions[index] = updated
    }

    await this.writeFile(this.rolePermissionsPath, rolePermissions)
    return updated
  }

  // =========================================================================
  // Sidebar Menu Operations
  // =========================================================================

  async getSidebarMenu(): Promise<SidebarMenuGroup[]> {
    try {
      const content = await fs.readFile(this.sidebarMenuPath, 'utf-8')
      const data = JSON.parse(content)
      return data.menu || []
    } catch (error) {
      console.error(`Failed to read ${this.sidebarMenuPath}:`, error)
      return []
    }
  }

  async updatePageRequiredRoles(
    pageKey: string,
    requiredRoles: string[] | null,
  ): Promise<void> {
    // Queue this write operation to prevent concurrent file writes
    const writeOperation = async () => {
      try {
        const content = await fs.readFile(this.sidebarMenuPath, 'utf-8')
        const data = JSON.parse(content)
        const menu = data.menu || []

        // Find and update the page
        let found = false

        for (const group of menu) {
          const page = group.pages.find((p: any) => p.pageKey === pageKey)
          if (page) {
            page.requiredRoles = requiredRoles
            found = true
            break
          }
        }

        if (!found) {
          throw new Error(`Page ${pageKey} not found in sidebar menu`)
        }

        // Write updated data back to file
        const updatedContent = JSON.stringify(data, null, 2)
        await fs.writeFile(this.sidebarMenuPath, updatedContent, 'utf-8')
      } catch (error) {
        console.error(`Failed to update page ${pageKey}:`, error)
        throw new Error(`Failed to update sidebar menu: ${error instanceof Error ? error.message : 'Unknown error'}`)
      }
    }

    // Chain this operation to the lock to ensure sequential writes
    sidebarMenuWriteLock = sidebarMenuWriteLock.then(
      () => writeOperation(),
      () => writeOperation()
    )

    // Wait for this operation to complete
    await sidebarMenuWriteLock
  }
}
