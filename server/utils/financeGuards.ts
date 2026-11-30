/**
 * Who may do what, and on which day status, in the finance services
 * (Money Transfer + Bill Payment) — BUG-037. Owner decisions, 21 Nov 2026:
 *
 *   Roles — Manager-side work (transactions, opening balance, favorites, Step 1, Step 2):
 *           manager, assistant_manager, owner (owner covers days the managers are off);
 *           audit (incl. Auditor send-back): auditor; approve (incl. Owner send-back): owner
 *   Day status — see DAY_STATUS_RULES; anything else → 409 with a Thai message
 *   (Owner, 30 Nov 2026: the opening balance follows the transaction rule, incl. needs_correction;
 *   Step 1 also accepts a day with no summary — old data has days with transactions but no summary)
 */
import { ROLES, type RoleId } from '~/types/permissions'
import { WORKFLOW_STATUS_MAP, type UnifiedWorkflowStatus } from '~/types/shared-workflow'

export const FINANCE_ROLES = {
  manager: [ROLES.MANAGER, ROLES.ASSISTANT_MANAGER, ROLES.OWNER],
  auditor: [ROLES.AUDITOR],
  owner: [ROLES.OWNER],
} as const satisfies Record<string, readonly RoleId[]>

export type FinanceDayAction = 'record' | 'step1' | 'step2' | 'audit' | 'approve'

/** null = the day has no summary yet (nothing recorded) */
type DayStatus = UnifiedWorkflowStatus | null

export const DAY_STATUS_RULES: Record<FinanceDayAction, { label: string; allowed: readonly DayStatus[] }> = {
  // add / edit / delete / complete / change status of a transaction, set the opening balance
  record: { label: 'บันทึกหรือแก้ไขรายการ', allowed: [null, 'step1_in_progress', 'needs_correction'] },
  // a day with no summary is still being recorded (summaries start with the first write)
  step1: { label: 'ยืนยันบันทึกรายการ (Step 1)', allowed: [null, 'step1_in_progress', 'needs_correction'] },
  step2: { label: 'ยืนยันการตรวจนับ (Step 2)', allowed: ['step1_completed'] },
  audit: { label: 'บันทึกผลการตรวจสอบ', allowed: ['step2_completed', 'step2_completed_with_notes'] },
  approve: { label: 'บันทึกการอนุมัติ', allowed: ['audited', 'audited_with_issues'] },
}

function statusLabel(status: DayStatus | string): string {
  if (!status) return 'ยังไม่เริ่มบันทึก'
  return WORKFLOW_STATUS_MAP[status as UnifiedWorkflowStatus]?.label ?? status
}

/** Thai error message when `action` is not allowed on a day in `status`, otherwise null */
export function dayStatusError(action: FinanceDayAction, status: string | null | undefined): string | null {
  const rule = DAY_STATUS_RULES[action]
  const current = (status ?? null) as DayStatus
  if (rule.allowed.includes(current)) return null
  const allowed = rule.allowed.map(statusLabel).join(' / ')
  return `${rule.label}ไม่ได้ — วันนี้อยู่ในสถานะ "${statusLabel(current)}" (ทำได้เมื่อสถานะเป็น ${allowed})`
}

/** Throw 409 when `action` is not allowed on a day in `status` */
export function assertDayStatus(action: FinanceDayAction, status: string | null | undefined): void {
  const message = dayStatusError(action, status)
  if (message) throw createError({ statusCode: 409, message })
}
