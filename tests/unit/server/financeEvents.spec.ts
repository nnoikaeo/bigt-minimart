/* eslint-disable */
// @ts-nocheck
import { describe, it, expect, vi } from 'vitest'

vi.stubGlobal('createError', ({ statusCode, message }) => Object.assign(new Error(message), { statusCode }))
vi.stubGlobal('getHeader', (event, name) => event.headers[name.toLowerCase()])

const { getRequestId, requestFingerprint, newFinanceEvent, maskForEvent, replayIfDuplicate } =
  await import('~/server/utils/financeEvents')

const ID_RE = /^[A-Za-z0-9-]{8,64}$/
const withHeader = (value) => ({ headers: value === undefined ? {} : { 'x-request-id': value } })

describe('getRequestId', () => {
  it('returns a well-formed header value', () => {
    expect(getRequestId(withHeader('abc12345-XYZ'))).toBe('abc12345-XYZ')
  })
  it.each([
    ['missing', undefined],
    ['too short', 'abc'],
    ['bad characters', 'abc12345/../x'],
    ['too long', 'a'.repeat(65)],
  ])('%s → a new id that matches the format', (_label, value) => {
    const id = getRequestId(withHeader(value))
    expect(id).toMatch(ID_RE)
    expect(id).not.toBe(value)
  })
})

describe('requestFingerprint', () => {
  const base = { actorUid: 'u1', service: 'mt', command: 'txn.create', targetId: '2026-12-11', payload: { a: 1, b: 2 } }

  it('is a sha256 hex string', () => {
    expect(requestFingerprint(base)).toMatch(/^[0-9a-f]{64}$/)
  })
  it('ignores key order (recursively)', () => {
    const a = requestFingerprint({ ...base, payload: { a: 1, b: { x: 1, y: [1, { p: 1, q: 2 }] } } })
    const b = requestFingerprint({ ...base, payload: { b: { y: [1, { q: 2, p: 1 }], x: 1 }, a: 1 } })
    expect(a).toBe(b)
    expect(requestFingerprint({ ...base, payload: { b: 2, a: 1 } })).toBe(requestFingerprint(base))
  })
  it.each([
    ['actorUid', { actorUid: 'u2' }],
    ['service', { service: 'bp' }],
    ['command', { command: 'txn.edit' }],
    ['targetId', { targetId: 'other' }],
    ['payload', { payload: { a: 1, b: 3 } }],
  ])('differs when %s differs', (_label, change) => {
    expect(requestFingerprint({ ...base, ...change })).not.toBe(requestFingerprint(base))
  })
})

describe('newFinanceEvent', () => {
  const base = {
    service: 'mt',
    date: '2026-12-11',
    actorUid: 'u1',
    actorName: 'สมชาย',
    requestId: 'req-12345678',
    requestHash: 'h',
    type: 'txn.created',
    entity: { kind: 'transaction', id: 't1' },
  }

  it('uses seq in the id and the given time', () => {
    const ev = newFinanceEvent(base, 1, new Date('2026-12-11T03:00:00.000Z'))
    expect(ev.id).toBe('req-12345678-1')
    expect(ev.at).toBe('2026-12-11T03:00:00.000Z')
    expect(ev.type).toBe('txn.created')
  })
  it('defaults to -0', () => {
    expect(newFinanceEvent(base).id).toBe('req-12345678-0')
  })
})

describe('maskForEvent', () => {
  it('masks identifying fields', () => {
    expect(
      maskForEvent({ accountNumber: '1234567890', promptpayIdentifier: '0812345678', accountName: 'สมชาย', customerName: 'ก', amount: 500 }),
    ).toEqual({ accountNumber: '••••7890', promptpayIdentifier: '••••5678', accountName: '[changed]', customerName: '[changed]', amount: 500 })
  })
  it('masks promptpayAccountName and leaves other fields alone', () => {
    expect(maskForEvent({ promptpayAccountName: 'x', notes: 'n' })).toEqual({ promptpayAccountName: '[changed]', notes: 'n' })
  })
  it('does not mutate its input', () => {
    const input = { accountNumber: '1234567890' }
    maskForEvent(input)
    expect(input.accountNumber).toBe('1234567890')
  })
})

describe('replayIfDuplicate', () => {
  const first = { id: 'req-12345678-0', requestId: 'req-12345678', requestHash: 'hash-a' }
  const storeWith = (found) => ({ findEventByRequestId: vi.fn(async () => found) })

  it('not found → undefined, replay not called', async () => {
    const replay = vi.fn()
    const store = storeWith(null)
    expect(await replayIfDuplicate(store, 'req-12345678', 'hash-a', replay)).toBeUndefined()
    expect(store.findEventByRequestId).toHaveBeenCalledWith('req-12345678')
    expect(replay).not.toHaveBeenCalled()
  })
  it('found with the same hash → result of replay(first)', async () => {
    const replay = vi.fn(async (ev) => ({ ok: true, id: ev.id }))
    expect(await replayIfDuplicate(storeWith(first), 'req-12345678', 'hash-a', replay)).toEqual({ ok: true, id: 'req-12345678-0' })
    expect(replay).toHaveBeenCalledWith(first)
  })
  it('found with a different hash → 409', async () => {
    const replay = vi.fn()
    await expect(replayIfDuplicate(storeWith(first), 'req-12345678', 'hash-b', replay)).rejects.toMatchObject({
      statusCode: 409,
      message: 'รหัสคำขอนี้ถูกใช้กับข้อมูลอื่นแล้ว',
    })
    expect(replay).not.toHaveBeenCalled()
  })
})
