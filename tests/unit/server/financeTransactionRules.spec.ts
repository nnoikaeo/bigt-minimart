/* eslint-disable */
// @ts-nocheck
import { describe, it, expect, vi } from 'vitest'

vi.stubGlobal('createError', ({ statusCode, message }) => Object.assign(new Error(message), { statusCode }))

const {
  ALLOWED_STATUS_TRANSITIONS,
  assertStatusTransition,
  assertDeletable,
  editChanges,
  assertEditReason,
  MT_EDIT_FIELDS,
  BP_EDIT_FIELDS,
} = await import('~/server/utils/financeTransactionRules')

function thrown(fn) {
  try {
    fn()
  } catch (err) {
    return err
  }
  return null
}

describe('ALLOWED_STATUS_TRANSITIONS', () => {
  it('matches the R1 rules', () => {
    expect(ALLOWED_STATUS_TRANSITIONS).toEqual({
      draft: ['cancelled'],
      completed: ['on_hold'],
      on_hold: ['completed', 'cancelled'],
      cancelled: [],
    })
  })
})

describe('assertStatusTransition', () => {
  it('completed → draft is 400', () => {
    expect(thrown(() => assertStatusTransition('completed', 'draft'))?.statusCode).toBe(400)
  })
  it('on_hold → completed is allowed', () => {
    expect(thrown(() => assertStatusTransition('on_hold', 'completed'))).toBeNull()
  })
  it('cancelled → anything is 400', () => {
    expect(thrown(() => assertStatusTransition('cancelled', 'completed'))?.statusCode).toBe(400)
  })
})

describe('assertDeletable', () => {
  it('draft can be deleted', () => {
    expect(thrown(() => assertDeletable('draft'))).toBeNull()
  })
  it.each(['completed', 'on_hold', 'cancelled'])('%s → 422', (status) => {
    const err = thrown(() => assertDeletable(status))
    expect(err?.statusCode).toBe(422)
    expect(err?.message).toBe('Only draft transactions can be deleted')
  })
})

describe('editChanges', () => {
  const existing = { amount: 100, notes: 'a', recordedBy: 'u1' }
  const fields = ['amount', 'notes']

  it('null when nothing changes', () => {
    expect(editChanges(existing, { amount: 100, notes: 'a' }, fields)).toBeNull()
  })
  it('null when the update value is undefined', () => {
    expect(editChanges(existing, { amount: undefined }, fields)).toBeNull()
  })
  it('null when only fields outside the list change', () => {
    expect(editChanges(existing, { recordedBy: 'u2' }, fields)).toBeNull()
  })
  it('before / after when amount changes', () => {
    expect(editChanges(existing, { amount: 150 }, fields)).toEqual({ before: { amount: 100 }, after: { amount: 150 } })
  })
})

describe('assertEditReason', () => {
  const changes = { before: { amount: 100 }, after: { amount: 150 } }

  it('completed with a blank reason → 400', () => {
    const err = thrown(() => assertEditReason('completed', changes, '  '))
    expect(err?.statusCode).toBe(400)
    expect(err?.message).toBe('กรุณาระบุเหตุผลการแก้ไข')
  })
  it('on_hold with no reason → 400', () => {
    const err = thrown(() => assertEditReason('on_hold', changes, undefined))
    expect(err?.statusCode).toBe(400)
    expect(err?.message).toBe('กรุณาระบุเหตุผลการแก้ไข')
  })
  it('completed with a reason is fine', () => {
    expect(thrown(() => assertEditReason('completed', changes, 'พิมพ์ผิด'))).toBeNull()
  })
  it('draft needs no reason', () => {
    expect(thrown(() => assertEditReason('draft', changes, ''))).toBeNull()
  })
  it('no changes needs no reason', () => {
    expect(thrown(() => assertEditReason('completed', null, ''))).toBeNull()
  })
})

describe('edit field lists', () => {
  it('MT', () => {
    expect([...MT_EDIT_FIELDS]).toEqual([
      'datetime', 'transactionType', 'channel', 'promptpayIdentifierType', 'promptpayIdentifier',
      'promptpayAccountName', 'bankName', 'accountNumber', 'accountName', 'amount', 'commission',
      'commissionType', 'customerName', 'notes',
    ])
  })
  it('BP', () => {
    expect([...BP_EDIT_FIELDS]).toEqual(['transactionType', 'billType', 'amount', 'commission', 'customerName', 'notes'])
  })
})
