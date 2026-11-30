/**
 * Helpers shared by the Firestore repositories (firebase-admin, server only).
 *
 * A repository takes either a Firestore instance (tests: emulator) or an async provider
 * (the app: `server/utils/repositories.ts` imports `server/utils/firebase-admin` only when
 * the first Firestore call is made, so DATA_BACKEND=json never loads the Admin SDK).
 */
import type { Firestore } from 'firebase-admin/firestore'

export type FirestoreSource = Firestore | (() => Promise<Firestore>)

export function resolveFirestore(source: FirestoreSource): Promise<Firestore> {
  return typeof source === 'function' ? source() : Promise.resolve(source)
}

/** Firestore rejects `undefined` values — drop those keys (top level only) */
export function withoutUndefined<T extends object>(obj: T): T {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as T
}

/** Field used to keep JSON-file order in Firestore lists; never returned to callers */
export const SORT_FIELD = 'sortOrder'

/** Sort docs by SORT_FIELD (missing = last), then by id; strip SORT_FIELD */
export function inFileOrder<T>(docs: { id: string; data: () => Record<string, unknown> }[]): T[] {
  const order = (data: Record<string, unknown>) =>
    typeof data[SORT_FIELD] === 'number' ? (data[SORT_FIELD] as number) : Number.MAX_SAFE_INTEGER
  return docs
    .map(d => ({ id: d.id, data: d.data() }))
    .sort((a, b) => order(a.data) - order(b.data) || a.id.localeCompare(b.id))
    .map(d => stripSortField<T>(d.data))
}

export function stripSortField<T>(data: Record<string, unknown>): T {
  const { [SORT_FIELD]: _omit, ...rest } = data
  return rest as T
}
