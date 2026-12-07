/* eslint-disable */
// @ts-nocheck
import { describe, it, expect, vi, beforeEach } from 'vitest'

const { verifyIdToken, getUserById, getRolePermissions } = vi.hoisted(() => ({
  verifyIdToken: vi.fn(),
  getUserById: vi.fn(),
  getRolePermissions: vi.fn(),
}))

vi.mock('~/server/utils/firebase-admin', () => ({
  adminAuth: { verifyIdToken },
}))
vi.mock('~/server/utils/repositories', () => ({
  getAccessControlRepository: () => ({ getUserById, getRolePermissions }),
  getDataBackend: () => 'json',
}))

vi.stubGlobal('getRequestHeader', (event, name) => event.headers[name])
vi.stubGlobal('createError', ({ statusCode, message }) => Object.assign(new Error(message), { statusCode }))

const { requireServerAuth, requireServerRole, requireServerPermission } = await import('~/server/utils/serverAuth')

const authedEvent = () => ({ headers: { authorization: 'Bearer token' }, context: {} })

describe('requireServerAuth display name', () => {
  beforeEach(() => {
    verifyIdToken.mockReset()
    getUserById.mockReset()
    verifyIdToken.mockResolvedValue({ uid: 'u1', email: 'tip@bigt.co.th' })
  })

  it('uses the display name from users.json instead of the email', async () => {
    getUserById.mockResolvedValue({ uid: 'u1', displayName: 'พรทิพย์ เรือนสุข' })
    const user = await requireServerAuth(authedEvent())
    expect(user.name).toBe('พรทิพย์ เรือนสุข')
    expect(getUserById).toHaveBeenCalledWith('u1')
  })

  it('falls back to the email when the user is not in users.json', async () => {
    getUserById.mockResolvedValue(null)
    const user = await requireServerAuth(authedEvent())
    expect(user.name).toBe('tip@bigt.co.th')
  })

  it('still authenticates when users.json cannot be read', async () => {
    getUserById.mockRejectedValue(new Error('read failed'))
    const user = await requireServerAuth(authedEvent())
    expect(user.uid).toBe('u1')
    expect(user.name).toBe('tip@bigt.co.th')
  })

  it('rejects an invalid token with 401', async () => {
    verifyIdToken.mockRejectedValue(new Error('bad token'))
    await expect(requireServerAuth(authedEvent())).rejects.toMatchObject({ statusCode: 401 })
  })
})

describe('requireServerRole', () => {
  const MANAGER_SIDE = ['manager', 'assistant_manager', 'owner']

  beforeEach(() => {
    verifyIdToken.mockReset()
    getUserById.mockReset()
    verifyIdToken.mockResolvedValue({ uid: 'u1', email: 'x@bigt.co.th' })
  })

  it('allows a user with one of the roles', async () => {
    getUserById.mockResolvedValue({ uid: 'u1', displayName: 'น้ำผึ้ง', roles: ['cashier', 'assistant_manager'], isActive: true })
    const user = await requireServerRole(authedEvent(), MANAGER_SIDE)
    expect(user.uid).toBe('u1')
    expect(user.roles).toEqual(['cashier', 'assistant_manager'])
  })

  it('rejects a user without the role with 403 (Thai message)', async () => {
    getUserById.mockResolvedValue({ uid: 'u1', roles: ['auditor'], isActive: true })
    await expect(requireServerRole(authedEvent(), ['owner'])).rejects.toMatchObject({
      statusCode: 403,
      message: 'ไม่มีสิทธิ์ทำรายการนี้ — ต้องเป็น เจ้าของร้าน',
    })
  })

  it('rejects a deactivated user with 403', async () => {
    getUserById.mockResolvedValue({ uid: 'u1', roles: ['owner'], isActive: false })
    await expect(requireServerRole(authedEvent(), ['owner'])).rejects.toMatchObject({ statusCode: 403 })
  })

  it('rejects a user who is not in users.json with 403', async () => {
    getUserById.mockResolvedValue(null)
    await expect(requireServerRole(authedEvent(), MANAGER_SIDE)).rejects.toMatchObject({ statusCode: 403 })
  })

  it('returns 503 when users.json cannot be read', async () => {
    getUserById.mockRejectedValue(new Error('read failed'))
    await expect(requireServerRole(authedEvent(), MANAGER_SIDE)).rejects.toMatchObject({ statusCode: 503 })
  })

  it('still rejects a missing token with 401', async () => {
    await expect(requireServerRole({ headers: {}, context: {} }, MANAGER_SIDE)).rejects.toMatchObject({ statusCode: 401 })
  })
})

describe('requireServerPermission (role permissions from Access Control)', () => {
  const PERMS = {
    owner: { 'approve-sales': true, 'create-sales': true },
    auditor: { 'approve-sales': false, 'create-sales': true },
    cashier: {},
  }

  beforeEach(() => {
    verifyIdToken.mockReset()
    getUserById.mockReset()
    getRolePermissions.mockReset()
    verifyIdToken.mockResolvedValue({ uid: 'u1', email: 'x@bigt.co.th' })
    getRolePermissions.mockImplementation(async roleId => ({ roleId, permissions: PERMS[roleId] ?? {} }))
  })

  it('allows a user when one of their roles grants the permission', async () => {
    getUserById.mockResolvedValue({ uid: 'u1', roles: ['cashier', 'auditor'], isActive: true })
    const user = await requireServerPermission(authedEvent(), 'create-sales')
    expect(user.uid).toBe('u1')
  })

  it('rejects with 403 when no role grants it (permission set to false)', async () => {
    getUserById.mockResolvedValue({ uid: 'u1', roles: ['auditor'], isActive: true })
    await expect(requireServerPermission(authedEvent(), 'approve-sales')).rejects.toMatchObject({ statusCode: 403 })
  })

  it('rejects a deactivated user with 403 even when the role grants it', async () => {
    getUserById.mockResolvedValue({ uid: 'u1', roles: ['owner'], isActive: false })
    await expect(requireServerPermission(authedEvent(), 'approve-sales')).rejects.toMatchObject({ statusCode: 403 })
  })

  it('rejects a user who is not in the users list with 403', async () => {
    getUserById.mockResolvedValue(null)
    await expect(requireServerPermission(authedEvent(), 'create-sales')).rejects.toMatchObject({ statusCode: 403 })
  })

  it('returns 503 when the role permissions cannot be read', async () => {
    getUserById.mockResolvedValue({ uid: 'u1', roles: ['owner'], isActive: true })
    getRolePermissions.mockRejectedValue(new Error('read failed'))
    await expect(requireServerPermission(authedEvent(), 'create-sales')).rejects.toMatchObject({ statusCode: 503 })
  })

  it('returns 503 when the users list cannot be read', async () => {
    getUserById.mockRejectedValue(new Error('read failed'))
    await expect(requireServerPermission(authedEvent(), 'create-sales')).rejects.toMatchObject({ statusCode: 503 })
  })

  it('still rejects a missing token with 401', async () => {
    await expect(requireServerPermission({ headers: {}, context: {} }, 'create-sales')).rejects.toMatchObject({ statusCode: 401 })
  })
})
