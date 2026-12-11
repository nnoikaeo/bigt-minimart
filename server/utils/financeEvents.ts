/**
 * Request-id contract and event helpers for the finance services — Finance Redesign R1.
 *
 * The web page sends one request id per confirmation in the `X-Request-Id` header.
 * The first event a request writes has id `${requestId}-0`, so a repeated request is found
 * by reading that one document; it replays the original answer when its fingerprint matches,
 * and gets 409 when the same id comes with different data.
 */
import { createHash, randomUUID } from 'node:crypto'
import type { H3Event } from 'h3'
import type { FinanceEvent, FinanceEventStore, FinanceService } from '~/types/finance-events'

const REQUEST_ID_RE = /^[A-Za-z0-9-]{8,64}$/

/** `X-Request-Id` when it is well-formed, otherwise a new id */
export function getRequestId(event: H3Event): string {
  const header = getHeader(event, 'x-request-id')
  return typeof header === 'string' && REQUEST_ID_RE.test(header) ? header : randomUUID()
}

/** JSON with object keys sorted at every level, so key order does not change the fingerprint */
function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value)) ?? 'null'
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys)
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const obj = value as Record<string, unknown>
    return Object.fromEntries(
      Object.keys(obj)
        .sort()
        .map(key => [key, sortKeys(obj[key])]),
    )
  }
  return value
}

/** sha256 (hex) of who sends what to which target */
export function requestFingerprint(input: {
  actorUid: string
  service: FinanceService
  command: string
  targetId: string
  payload: unknown
}): string {
  return createHash('sha256')
    .update(canonicalJson({
      actorUid: input.actorUid,
      service: input.service,
      command: input.command,
      targetId: input.targetId,
      payload: input.payload,
    }))
    .digest('hex')
}

/** event with id `${requestId}-${seq}` written at `now` */
export function newFinanceEvent(input: Omit<FinanceEvent, 'id' | 'at'>, seq = 0, now: Date = new Date()): FinanceEvent {
  return { ...input, id: `${input.requestId}-${seq}`, at: now.toISOString() }
}

/** fields kept as the last 4 characters */
const LAST_FOUR_FIELDS = ['accountNumber', 'promptpayIdentifier'] as const
/** fields kept only as "it changed" — every role can read the timeline */
const CHANGED_ONLY_FIELDS = ['accountName', 'promptpayAccountName', 'customerName'] as const
const CHANGED = '[changed]'

/** copy of `values` with identifying fields masked */
export function maskForEvent(values: Record<string, unknown>): Record<string, unknown> {
  const masked: Record<string, unknown> = { ...values }
  for (const key of LAST_FOUR_FIELDS) {
    const value = masked[key]
    if (value !== undefined && value !== null && value !== '') masked[key] = `••••${String(value).slice(-4)}`
  }
  for (const key of CHANGED_ONLY_FIELDS) {
    const value = masked[key]
    if (value !== undefined && value !== null && value !== '') masked[key] = CHANGED
  }
  return masked
}

/**
 * When `requestId` was already handled: the replayed answer if the fingerprint matches, 409 if not.
 * `undefined` = a new request; go on and write it.
 */
export async function replayIfDuplicate<R>(
  store: FinanceEventStore,
  requestId: string,
  requestHash: string,
  replay: (first: FinanceEvent) => Promise<R>,
): Promise<R | undefined> {
  const first = await store.findEventByRequestId(requestId)
  if (!first) return undefined
  if (first.requestHash !== requestHash) {
    throw createError({ statusCode: 409, message: 'รหัสคำขอนี้ถูกใช้กับข้อมูลอื่นแล้ว' })
  }
  return replay(first)
}
