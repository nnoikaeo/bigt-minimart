/* eslint-disable */
// @ts-nocheck
import { describe, it, expect, vi } from 'vitest'

vi.stubGlobal('createError', ({ statusCode, message }) => Object.assign(new Error(message), { statusCode }))

const { dayStatusError, assertDayStatus, FINANCE_ROLES } = await import('~/server/utils/financeGuards')

const ALL = [
  null,
  'step1_in_progress',
  'step1_completed',
  'step2_completed',
  'step2_completed_with_notes',
  'audited',
  'audited_with_issues',
  'approved',
  'approved_with_notes',
  'needs_correction',
]

const allowedFor = (action) => ALL.filter(s => dayStatusError(action, s) === null)

describe('dayStatusError (Owner decisions, 21 Nov 2026)', () => {
  it('transactions / opening balance: no summary, step1_in_progress, needs_correction', () => {
    expect(allowedFor('record')).toEqual([null, 'step1_in_progress', 'needs_correction'])
  })
  it('Step 1: step1_in_progress, needs_correction (and a day with no summary yet)', () => {
    expect(allowedFor('step1')).toEqual([null, 'step1_in_progress', 'needs_correction'])
  })
  it('Step 2: step1_completed only', () => {
    expect(allowedFor('step2')).toEqual(['step1_completed'])
  })
  it('audit: step2_completed*', () => {
    expect(allowedFor('audit')).toEqual(['step2_completed', 'step2_completed_with_notes'])
  })
  it('approve: audited*', () => {
    expect(allowedFor('approve')).toEqual(['audited', 'audited_with_issues'])
  })
  it('undefined status is treated as no summary', () => {
    expect(dayStatusError('record', undefined)).toBeNull()
  })
  it('message is Thai and names the current status', () => {
    expect(dayStatusError('approve', 'approved')).toBe(
      'บันทึกการอนุมัติไม่ได้ — วันนี้อยู่ในสถานะ "อนุมัติแล้ว" (ทำได้เมื่อสถานะเป็น ตรวจสอบแล้ว / ตรวจสอบแล้ว (มีปัญหา))'
    )
  })
})

describe('assertDayStatus', () => {
  it('throws 409 when not allowed', () => {
    expect(() => assertDayStatus('record', 'step2_completed')).toThrow(expect.objectContaining({ statusCode: 409 }))
  })
  it('does nothing when allowed', () => {
    expect(() => assertDayStatus('audit', 'step2_completed_with_notes')).not.toThrow()
  })
})

describe('FINANCE_ROLES', () => {
  it('owner can cover Manager-side work; audit = auditor; approve = owner', () => {
    expect(FINANCE_ROLES.manager).toEqual(['manager', 'assistant_manager', 'owner'])
    expect(FINANCE_ROLES.auditor).toEqual(['auditor'])
    expect(FINANCE_ROLES.owner).toEqual(['owner'])
  })
})
