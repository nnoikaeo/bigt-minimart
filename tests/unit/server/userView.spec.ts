// @vitest-environment node
/**
 * /api/users/* on the Access Control repository (launch plan PR 4): response shape and role rules.
 */
import { describe, expect, it } from 'vitest'
import type { User } from '~/types/access-control'
import { activeUsersWithRole, rolesWithPrimary, toUserView } from '~/server/utils/user-view'

const user = (uid: string, roles: User['roles'], isActive = true): User => ({
  uid, email: `${uid}@x.th`, displayName: uid, roles, primaryRole: roles.at(-1)!, isActive,
})

const USERS = [
  user('cashier', ['cashier']),
  user('manager', ['cashier', 'manager']),
  user('auditor', ['auditor']),
  user('left', ['cashier'], false),
]

describe('user-view', () => {
  it('toUserView adds role = primaryRole and keeps the rest', () => {
    expect(toUserView(USERS[1]!)).toEqual({ ...USERS[1], role: 'manager' })
  })

  it('activeUsersWithRole: active users only; role matches any of their roles', () => {
    expect(activeUsersWithRole(USERS).map(u => u.uid)).toEqual(['cashier', 'manager', 'auditor'])
    expect(activeUsersWithRole(USERS, 'cashier').map(u => u.uid)).toEqual(['cashier', 'manager'])
    expect(activeUsersWithRole(USERS, 'owner')).toEqual([])
  })

  it('rolesWithPrimary keeps the roles when the user has the role, else adds it', () => {
    expect(rolesWithPrimary(['cashier', 'manager'], 'cashier')).toEqual(['cashier', 'manager'])
    expect(rolesWithPrimary(['cashier'], 'auditor')).toEqual(['cashier', 'auditor'])
  })
})
