/**
 * Transaction rules shared by Money Transfer and Bill Payment — Finance Redesign R1.
 * Owner decision (BUG-062, 11 Dec 2026): only drafts can be deleted; a transaction that was
 * completed or on hold can only be cancelled. Editing a completed / on-hold transaction needs a reason.
 */

export type TxnStatus = 'draft' | 'completed' | 'on_hold' | 'cancelled'

export const ALLOWED_STATUS_TRANSITIONS: Readonly<Record<TxnStatus, readonly TxnStatus[]>> = {
  draft: ['cancelled'],
  completed: ['on_hold'],
  on_hold: ['completed', 'cancelled'],
  cancelled: [],
}

/** 400 when `from` → `to` is not an allowed status change */
export function assertStatusTransition(from: TxnStatus, to: TxnStatus): void {
  const allowed = ALLOWED_STATUS_TRANSITIONS[from] ?? []
  if (!allowed.includes(to)) {
    throw createError({ statusCode: 400, message: `Cannot change transaction status from ${from} to ${to}` })
  }
}

/** 422 unless the transaction is a draft */
export function assertDeletable(status: TxnStatus): void {
  if (status !== 'draft') {
    throw createError({ statusCode: 422, message: 'Only draft transactions can be deleted' })
  }
}

/** fields of `fields` whose value in `updates` differs from `existing`; null when none */
export function editChanges<T extends object>(
  existing: T,
  updates: Partial<T>,
  fields: readonly (keyof T)[],
): { before: Partial<T>; after: Partial<T> } | null {
  const before: Partial<T> = {}
  const after: Partial<T> = {}
  let changed = false
  for (const field of fields) {
    const next = updates[field]
    if (next === undefined) continue
    if (Object.is(next, existing[field])) continue
    before[field] = existing[field]
    after[field] = next
    changed = true
  }
  return changed ? { before, after } : null
}

/** 400 when a completed / on-hold transaction is changed without a reason */
export function assertEditReason(existingStatus: TxnStatus, changes: object | null, editReason?: string): void {
  if (!changes) return
  if (existingStatus !== 'completed' && existingStatus !== 'on_hold') return
  if (!editReason?.trim()) {
    throw createError({ statusCode: 400, message: 'กรุณาระบุเหตุผลการแก้ไข' })
  }
}

/** Money Transfer fields a user can edit (anything else in a PUT body is dropped) */
export const MT_EDIT_FIELDS: readonly string[] = [
  'datetime',
  'transactionType',
  'channel',
  'promptpayIdentifierType',
  'promptpayIdentifier',
  'promptpayAccountName',
  'bankName',
  'accountNumber',
  'accountName',
  'amount',
  'commission',
  'commissionType',
  'customerName',
  'notes',
]

/** Bill Payment fields a user can edit (anything else in a PUT body is dropped) */
export const BP_EDIT_FIELDS: readonly string[] = [
  'transactionType',
  'billType',
  'amount',
  'commission',
  'customerName',
  'notes',
]
