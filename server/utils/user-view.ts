/**
 * /api/users/* — the older single-role user API used by pages/admin/users.vue, backed by the
 * Access Control repository (launch plan PR 4; it used mock data before).
 *
 * Response shape: the Access Control user plus `role` (= primaryRole).
 */
import type { User, UserRole } from '~/types/access-control'

export type UserView = User & { role: UserRole }

export function toUserView(user: User): UserView {
  return { ...user, role: user.primaryRole }
}

/** Active users; with `role`, only users who have that role (any of their roles) */
export function activeUsersWithRole(users: User[], role?: string): User[] {
  return users.filter(u => u.isActive && (!role || u.roles.includes(role as UserRole)))
}

/** Roles after making `role` the primary role: kept as they are when the user has it, else added */
export function rolesWithPrimary(roles: UserRole[], role: UserRole): UserRole[] {
  return roles.includes(role) ? roles : [...roles, role]
}
