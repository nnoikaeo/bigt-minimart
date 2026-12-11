/**
 * Business events of the finance services (Money Transfer + Bill Payment) — Finance Redesign R1.
 * Events are append-only: the repository can add them, never edit or delete them.
 * Spec: docs/DEVELOPMENT/FINANCE_WORKFLOW_REDESIGN_DESIGN.md (4.2, 4.3)
 */

export type FinanceService = 'mt' | 'bp'

export type FinanceEventType =
  | 'txn.created'
  | 'txn.edited'
  | 'txn.completed'
  | 'txn.status_changed'
  | 'txn.draft_deleted'
  | 'opening.set'
  | 'opening.edited'
  // R1 only — R2b replaces these with `day.closed`
  | 'day.step1_completed'
  | 'day.step2_completed'
  | 'day.sent_back'
  | 'audit.submitted'
  | 'day.approved'

export interface FinanceEvent {
  /** `${requestId}-${seq}` — the first event of a request is always `-0` */
  id: string
  service: FinanceService
  /** business day, YYYY-MM-DD */
  date: string
  /** ISO timestamp the server wrote the event */
  at: string
  actorUid: string
  actorName: string
  requestId: string
  /** fingerprint of the request (see `requestFingerprint`) — same id with other data → 409 */
  requestHash: string
  type: FinanceEventType
  entity: { kind: 'transaction' | 'day'; id: string }
  /** identifying fields are masked before they are stored (`maskForEvent`) */
  before?: Record<string, unknown>
  after?: Record<string, unknown>
  reason?: string
}

export interface FinanceEventStore {
  /** throws when an event with the same id exists */
  appendEvent(event: FinanceEvent): Promise<FinanceEvent>
  /** oldest first (by `at`, then `id`) */
  getEventsByDate(date: string): Promise<FinanceEvent[]>
  /** reads the event with id `${requestId}-0` */
  findEventByRequestId(requestId: string): Promise<FinanceEvent | null>
}
