# Finance Redesign R1: ไทม์ไลน์ + เวลาเงินเคลื่อน — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan. **One task per chat.** Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ทุกการเปลี่ยนแปลงทางธุรกิจของ MT และ BP ถูกบันทึกเป็นเหตุการณ์ที่แก้ไม่ได้ ดูได้เป็นไทม์ไลน์ของวัน คำขอเดิมที่ส่งซ้ำไม่ทำให้ข้อมูลหรือเหตุการณ์ซ้ำ รายการเรียงตามเวลาที่เงินเคลื่อนแบบเดียวกันทั้งสองบริการ และ BP ลบได้เฉพาะ draft (BUG-062) โดย workflow เดิม (Step 1 / Step 2 / ตรวจ / อนุมัติ / ส่งคืน) ยังทำงานครบ

**Architecture:** เพิ่ม collection เหตุการณ์ต่อบริการ (`mtEvents` / `bpEvents`, JSON `*-events.json`) ใน repository เดิม เขียนใน unit เดียวกับข้อมูลธุรกิจ (`runInTransaction`) หน้าเว็บสร้าง requestId **หนึ่งค่าต่อการยืนยันหนึ่งครั้ง** แล้วส่งใน header `X-Request-Id` server ผูก requestId กับลายนิ้วมือของคำขอ (ผู้ทำ, บริการ, คำสั่ง, เป้าหมาย, ข้อมูล) เหตุการณ์แรกของคำขอมี id `${requestId}-0` เสมอ จึงตรวจคำขอซ้ำด้วยการอ่าน document ตาม id ได้ (Firestore ล็อก document ที่อ่าน แม้ยังไม่มี) คำขอซ้ำจริงได้คำตอบรูปเดิมของ route นั้น ใช้รหัสเดิมกับข้อมูลต่างได้ 409

**Tech Stack:** Nuxt 4 / Nitro, Vue 3 `<script setup lang="ts">`, Pinia, firebase-admin (Firestore), Vitest, zod

**Spec:** [`docs/DEVELOPMENT/FINANCE_WORKFLOW_REDESIGN_DESIGN.md`](../../DEVELOPMENT/FINANCE_WORKFLOW_REDESIGN_DESIGN.md) (ข้อ 4.2, 4.3, 5.4, 7 แถว R1) · ความต้องการ [`docs/REQUIREMENTS/FINANCE_WORKFLOW_REDESIGN.md`](../../REQUIREMENTS/FINANCE_WORKFLOW_REDESIGN.md) (ข้อ 3.9, 3.12) · แผนนี้ปรับตามผลตรวจของ Codex (11 ธ.ค. 2569)

---

## วิธีทำงาน: หนึ่งงานต่อหนึ่งแชท

ทุกแชทใหม่ทำตามนี้ก่อนเริ่ม:
1. อ่าน `CLAUDE.md`, ส่วน **Global Constraints**, **Review Focus** และ **ตารางความคืบหน้า** ของไฟล์นี้ แล้วอ่านงานของแชทนี้ทั้งหมด รวมถึงบล็อก **Interfaces → Consumes** (ชื่อและ signature ที่งานก่อนหน้าสร้างไว้ ให้เปิดไฟล์จริงตรวจว่ามีอยู่)
2. `git checkout feat/finance-redesign-r1 && git pull` (ถ้ามี remote) แล้ว `git log --oneline -15` ตรวจว่างานก่อนหน้าในตารางถูก commit แล้ว ถ้าไม่ตรงกับตาราง หยุดและแจ้ง Owner
3. รัน `npm test` (PowerShell) ให้ผ่านก่อนแก้อะไร
4. ทำงานตาม step จบด้วย commit ของงานนั้น แล้ว**ติ๊กตารางความคืบหน้า**ในไฟล์นี้ (commit รวมกับงาน)
5. ถ้างานนั้นมี **🛑 จุดตรวจ** ให้หยุดหลัง commit และบอก Owner ว่าพร้อมให้ผู้ตรวจ (Codex) ดู พร้อมรายการที่ควรดู

### ตารางความคืบหน้า
| งาน | เรื่อง | สถานะ | Commit |
|---|---|---|---|
| 1 | Branch, เอกสาร, ชนิด event, กฎล้วน, สัญญา requestId | ✅ 11 ธ.ค. 2569 | `761a9fb` (docs) + commit นี้ |
| 🛑 A | ตรวจสัญญา requestId และผลตอบกลับ | ✅ 11 ธ.ค. 2569 — Codex ผ่าน (ข้อแนะนำอยู่ในงาน 2, 5) | `78d1a95` |
| 2 | Events ใน MT repository | ☐ | |
| 3 | Events ใน BP repository | ☐ | |
| 🛑 B | ตรวจ repository ทั้งสองบน emulator | ☐ | |
| 4 | ลำดับเวลาเงินเคลื่อน | ☐ | |
| 5 | Route test harness + helper คำขอซ้ำ | ☐ | |
| 6 | Route ของ MT | ☐ | |
| 7 | Route ของ BP + BUG-062 | ☐ | |
| 8 | API ไทม์ไลน์, requestId ฝั่งหน้าเว็บ, store | ☐ | |
| 9 | หน้าจอไทม์ไลน์ + ป้าย | ☐ | |
| 10 | CI, เอกสาร, manual test | ☐ | |
| 🛑 C | ตรวจทั้ง branch ก่อนเปิด PR | ☐ | |

---

## Global Constraints

- Branch `feat/finance-redesign-r1` จาก `develop`, PR → `develop` (squash) ห้ามแตะ `main`
- MT และ BP เปลี่ยนเหมือนกันใน PR นี้ (กฎ Owner 2 พ.ย. 2569)
- ทุก write route: `await requireServerRole(event, FINANCE_ROLES.…)` ก่อน `try`, ทำงานใน `get…Repository().runInTransaction(async (repo) => …)` และ `assertDayStatus` อยู่ใน unit (เทสต์ `financeRoutesRequireAuth.spec.ts`)
- ผู้ทำมาจาก token (`authUser.uid` / `authUser.name`) เท่านั้น
- ไฟล์ใน `server/repositories/` import **ค่า**แบบ relative เท่านั้น (seed script รันนอก Nuxt)
- Client เรียก API ผ่าน `getApiFetch()` เท่านั้น; วันเวลาแสดงด้วย `formatThaiDateTime`
- Event ห้ามแก้หรือลบผ่าน repository (มีแค่ `appendEvent`) บน Firestore เขียนด้วย `tx.create()`
- เหตุการณ์แรกของทุกคำขอมี `id = ${requestId}-0` (ใช้ตรวจคำขอซ้ำ) เหตุการณ์ถัดไปในคำขอเดียวกันใช้ `-1`, `-2`
- **ข้อมูลระบุตัวตนในเหตุการณ์ถูกปิดบังก่อนเก็บ:** `accountNumber`, `promptpayIdentifier` เก็บแค่ 4 ตัวท้าย (`••••1234`); `accountName`, `promptpayAccountName`, `customerName` เก็บแค่ว่า "เปลี่ยน" (ค่า `'[changed]'`) — ทุก role ดูไทม์ไลน์ได้ จึงไม่ให้ค่าเต็มออกทาง API
- บันทึกเฉพาะเหตุการณ์ทางธุรกิจ (ข้อ 3.9) ไม่บันทึกรายการโปรด, `summaries/[date]/init` หรือการตั้งค่า
- ไอคอน `@heroicons/vue/24/outline`; logger `useLogger('…')`
- รัน `npm test` จาก PowerShell และ `npm run lint` ก่อน push; งานที่แตะ repository รัน `npm run test:emulator` ด้วย (ต้องมี Java 17)
- **ส่วนเบี่ยงจาก design ข้อ 4.3 (บันทึกใน design doc ในงาน 10):** R1 มี event type ชั่วคราว `day.step1_completed`, `day.step2_completed`, `day.sent_back` (R2b แทนด้วย `day.closed`), เพิ่มฟิลด์ `requestHash`, และปิดบังข้อมูลระบุตัวตน

## Review Focus

1. **ดับเบิลคลิก / server บันทึกแล้วแต่หน้าเว็บไม่ได้คำตอบแล้วกดใหม่** → รายการและเหตุการณ์อย่างละหนึ่ง และ store ไม่มีแถวซ้ำ — งาน 5 (handler test replay), งาน 8 (`useRequestIds` + store upsert test), manual E
2. **ตั้งใจทำสองรายการยอดเท่ากันติดกัน** → ได้สองรายการ (requestId ใหม่หลังสำเร็จ) — งาน 8 test
3. **ใช้ requestId เดิมกับข้อมูลต่าง** → 409 ไม่เขียนอะไร — งาน 1 (`requestFingerprint`), งาน 5 handler test
4. **ไฟล์ events ของ JSON เสีย** → การเขียนล้ม ไฟล์เดิมไม่ถูกทับ — งาน 2/3 contract test
5. **BP: completed → draft → ลบ, หรือแก้ `recordedBy` / `date` ผ่าน PUT** → ถูกบล็อกหรือถูกตัดทิ้ง — งาน 1 test + งาน 7 handler test

---

## File Structure

| ไฟล์ | หน้าที่ |
|---|---|
| `types/finance-events.ts` (ใหม่) | `FinanceEvent`, `FinanceEventType`, `FinanceEventStore` |
| `utils/finance-order.ts` (ใหม่) | ลำดับเวลาเงินเคลื่อนร่วม MT + BP |
| `utils/finance-event-labels.ts` (ใหม่) | ข้อความไทยของ event type และชื่อฟิลด์ |
| `composables/useRequestIds.ts` (ใหม่) | requestId หนึ่งค่าต่อการยืนยัน (คงไว้จนสำเร็จ) |
| `server/utils/financeEvents.ts` (ใหม่) | `getRequestId`, `requestFingerprint`, `newFinanceEvent`, `maskForEvent`, `replayIfDuplicate` |
| `server/utils/financeTransactionRules.ts` (ใหม่) | การเปลี่ยนสถานะ, ลบได้เฉพาะ draft, `editChanges`, `assertEditReason`, รายชื่อฟิลด์แก้ไข |
| `server/repositories/firestore-unit-of-work.ts` | `create()` → `tx.create()` |
| `server/repositories/{money-transfer,bill-payment}-{json,firestore}.repository.ts`, `seed.ts` | events |
| `server/repositories/bill-payment-flows.ts`, `utils/money-transfer-balance.ts` | เรียงด้วยลำดับร่วม |
| `server/api/{money-transfer,bill-payment}/**` (write routes ข้อ 6/7) | event + คำขอซ้ำ + ฟิลด์เวลา/แก้ไข |
| `server/api/{…}/summaries/[date]/events.get.ts` (ใหม่) | ไทม์ไลน์ |
| `tests/unit/server/routes/harness.ts` (ใหม่) | เรียก route handler จริงบน JSON repository ชั่วคราว |
| `stores/{money-transfer,bill-payment}.ts` | `requestId` ใน write action, upsert ตาม id, `dayEvents` + `fetchDayEvents` |
| `components/shared/{DayTimeline,EditedBadge}.vue` (ใหม่) + components/pages ของทั้งสองบริการ | หน้าจอ |
| `.github/workflows/pr-check.yml` | `npm test` |

---

### งาน 1: Branch, เอกสาร, ชนิด event, กฎล้วน, สัญญา requestId

**Files:**
- Create: `types/finance-events.ts`, `server/utils/financeEvents.ts`, `server/utils/financeTransactionRules.ts`
- Test: `tests/unit/server/financeEvents.spec.ts`, `tests/unit/server/financeTransactionRules.spec.ts`

**Interfaces:**
- Produces:
  ```ts
  // types/finance-events.ts
  export type FinanceService = 'mt' | 'bp'
  export type FinanceEventType =
    | 'txn.created' | 'txn.edited' | 'txn.completed' | 'txn.status_changed' | 'txn.draft_deleted'
    | 'opening.set' | 'opening.edited'
    | 'day.step1_completed' | 'day.step2_completed' | 'day.sent_back'   // R1 only
    | 'audit.submitted' | 'day.approved'
  export interface FinanceEvent {
    id: string; service: FinanceService; date: string; at: string
    actorUid: string; actorName: string
    requestId: string; requestHash: string
    type: FinanceEventType
    entity: { kind: 'transaction' | 'day'; id: string }
    before?: Record<string, unknown>; after?: Record<string, unknown>
    reason?: string
  }
  export interface FinanceEventStore {
    appendEvent(event: FinanceEvent): Promise<FinanceEvent>          // throws when the id exists
    getEventsByDate(date: string): Promise<FinanceEvent[]>           // oldest first (at, then id)
    findEventByRequestId(requestId: string): Promise<FinanceEvent | null>  // reads id `${requestId}-0`
  }
  // server/utils/financeEvents.ts
  export function getRequestId(event: H3Event): string   // header x-request-id if /^[A-Za-z0-9-]{8,64}$/, else crypto.randomUUID()
  export function requestFingerprint(input: { actorUid: string; service: FinanceService; command: string; targetId: string; payload: unknown }): string
  export function newFinanceEvent(input: Omit<FinanceEvent, 'id' | 'at'>, seq?: number, now?: Date): FinanceEvent
  export function maskForEvent(values: Record<string, unknown>): Record<string, unknown>
  export async function replayIfDuplicate<R>(store: FinanceEventStore, requestId: string, requestHash: string,
    replay: (first: FinanceEvent) => Promise<R>): Promise<R | undefined>
  // server/utils/financeTransactionRules.ts
  export type TxnStatus = 'draft' | 'completed' | 'on_hold' | 'cancelled'
  export const ALLOWED_STATUS_TRANSITIONS: Readonly<Record<TxnStatus, readonly TxnStatus[]>>
  export function assertStatusTransition(from: TxnStatus, to: TxnStatus): void   // 400
  export function assertDeletable(status: TxnStatus): void                       // 422
  export function editChanges<T extends object>(existing: T, updates: Partial<T>, fields: readonly (keyof T)[]):
    { before: Partial<T>; after: Partial<T> } | null
  export function assertEditReason(existingStatus: TxnStatus, changes: object | null, editReason?: string): void  // 400
  export const MT_EDIT_FIELDS: readonly string[]   // datetime, transactionType, channel, promptpayIdentifierType, promptpayIdentifier, promptpayAccountName, bankName, accountNumber, accountName, amount, commission, commissionType, customerName, notes
  export const BP_EDIT_FIELDS: readonly string[]   // transactionType, billType, amount, commission, customerName, notes
  ```

- [x] **Step 1: Branch + เอกสาร** — `git checkout develop && git pull && git checkout -b feat/finance-redesign-r1`; commit เอกสารที่ยังไม่ได้ commit จากการออกแบบ (`docs/REQUIREMENTS/FINANCE_WORKFLOW_REDESIGN.md`, `docs/DEVELOPMENT/FINANCE_WORKFLOW_REDESIGN_{BUILD_OPTIONS,DESIGN}.md`, แผนนี้, `docs/README.md`, แถว BUG-062 ใน `docs/PROGRESS/TESTING_PLAN.md`) เป็น `docs: finance workflow redesign requirements, design and R1 plan`
- [x] **Step 2: Write the failing tests** (stub `createError` แบบ `financeGuards.spec.ts`; mock `getHeader`)
  - `ALLOWED_STATUS_TRANSITIONS` = `{ draft: ['cancelled'], completed: ['on_hold'], on_hold: ['completed','cancelled'], cancelled: [] }`
  - `assertStatusTransition('completed','draft')` → 400; `('on_hold','completed')` ไม่ throw
  - `assertDeletable('draft')` ไม่ throw; `completed` / `on_hold` / `cancelled` → 422 `'Only draft transactions can be deleted'`
  - `editChanges` คืน `null` เมื่อไม่มีค่าเปลี่ยน, เมื่อค่าเป็น `undefined`, และเมื่อเปลี่ยนเฉพาะฟิลด์นอกรายการ; คืน `{before:{amount:100},after:{amount:150}}` เมื่อเปลี่ยน amount
  - `assertEditReason('completed', changes, '  ')` → 400 `'กรุณาระบุเหตุผลการแก้ไข'`; `on_hold` เหมือนกัน; `draft` หรือ `changes === null` ไม่ throw
  - `getRequestId`: header ถูกรูป → คืนค่านั้น; ผิดรูป/ไม่มี → ค่าใหม่ที่ตรง regex
  - `requestFingerprint`: payload `{a:1,b:2}` กับ `{b:2,a:1}` ได้ค่าเดียวกัน (เรียง key); ต่าง `actorUid` / `command` / `targetId` / payload → ต่างกัน; คืน hex 64 ตัว (sha256)
  - `newFinanceEvent(base, 1, new Date('2026-12-11T03:00:00.000Z'))` → `id === \`${base.requestId}-1\``, `at` ตรง; ไม่ส่ง seq → `-0`
  - `maskForEvent({ accountNumber: '1234567890', promptpayIdentifier: '0812345678', accountName: 'สมชาย', customerName: 'ก', amount: 500 })` → `{ accountNumber: '••••7890', promptpayIdentifier: '••••5678', accountName: '[changed]', customerName: '[changed]', amount: 500 }`
  - `replayIfDuplicate`: ไม่พบ → `undefined` และไม่เรียก replay; พบและ hash ตรง → คืนผลของ `replay(first)`; พบแต่ hash ต่าง → 409 `'รหัสคำขอนี้ถูกใช้กับข้อมูลอื่นแล้ว'`
- [x] **Step 3: Run to verify fail** — `npm test -- tests/unit/server/financeTransactionRules.spec.ts tests/unit/server/financeEvents.spec.ts` Expected: FAIL (module not found)
- [x] **Step 4: Implement** ตาม Interfaces (`requestFingerprint` ใช้ `node:crypto` `createHash('sha256')` กับ JSON ที่เรียง key แบบ recursive)
- [x] **Step 5: Run to verify pass** — คำสั่งเดิม Expected: PASS
- [x] **Step 6: Commit** — `feat(finance): event types, transaction rules and request-id contract (R1)`; ติ๊กตาราง
- [ ] **🛑 จุดตรวจ A:** หยุดและบอก Owner ให้ผู้ตรวจดู `types/finance-events.ts` + `server/utils/financeEvents.ts` (ลายนิ้วมือ, 409, การปิดบัง, id `-0`)

---

### งาน 2: Events ใน Money Transfer repository

**Files:**
- Modify: `server/repositories/firestore-unit-of-work.ts`, `server/repositories/money-transfer-json.repository.ts`, `server/repositories/money-transfer-firestore.repository.ts`, `types/repositories.ts` (`IMoneyTransferRepository extends FinanceEventStore`), `server/repositories/seed.ts`
- Test: `tests/unit/server/moneyTransferRepository.contract.spec.ts`, `tests/unit/server/seed.contract.spec.ts`

**Interfaces:**
- Consumes: `FinanceEvent`, `FinanceEventStore` (งาน 1)
- Produces: `FirestoreUnitOfWork.create<T extends object>(collection: string, id: string, data: T): void`; `MONEY_TRANSFER_COLLECTIONS.events = 'mtEvents'`; ไฟล์ `money-transfer-events.json`; `MoneyTransferSeedData.events?: FinanceEvent[]`

- [ ] **Step 1: Write the failing contract tests** (กลุ่ม `events` ในทั้งสอง backend)
  - `appends and lists by date, oldest first (at, then id)`
  - `rejects a second event with the same id` (เหลือชิ้นเดียว)
  - `finds the first event of a request by requestId, or null` (จุดตรวจ A: ต้องพิสูจน์บน store จริงทั้ง JSON และ Firestore emulator — เทสต์งาน 1 ใช้ store จำลอง)
  - `an error rolls back the event`: ใน unit → `appendEvent` + `addTransaction` แล้ว throw → อ่านกลับไม่พบทั้งสอง
  - `reads inside the unit see its own event`
  - `two concurrent units with different requestIds both keep their events`
  - `two concurrent units with the same requestId keep one event`: ทั้งสอง unit ทำ `findEventByRequestId` → ไม่พบ → `appendEvent(id -0)`; ผลรวมมี event เดียว และ unit ที่สองจบด้วยการเห็น event (Firestore retry) หรือ throw — ห้ามมีสองชิ้น
  - **JSON เท่านั้น:** `a corrupt events file stops writes and keeps the file` (เขียน `{` ลงไฟล์ events → unit ที่ append ต้อง throw และเนื้อไฟล์ยังเป็น `{`); `a missing events file starts empty`
  - `seed.contract.spec.ts`: seed ที่มี events แล้ว `deleteTestData` → `mtEvents` ถูกนับและว่าง
- [ ] **Step 2: Run to verify fail** — `npm test -- tests/unit/server/moneyTransferRepository.contract.spec.ts` Expected: FAIL
- [ ] **Step 3: Implement**
  - `FirestoreUnitOfWork`: `private created = new Set<string>()`; `create()` ตั้ง cache + dirty + created; `flush()` ใช้ `tx.create(ref, data)` สำหรับ key ใน `created`
  - JSON: field `events`; โหลด `money-transfer-events.json` — **`ENOENT` → `[]`; error อื่น (อ่านไม่ได้ / parse ไม่ได้) → เก็บไว้ แล้ว `runInTransaction` throw ก่อนเรียก `fn`** (ไม่ save ทับ); รวมใน snapshot / rollback / `save()`; `appendEvent` id ซ้ำ → throw `Error('Event <id> already exists')`; `findEventByRequestId` หา id `${requestId}-0`
  - Firestore: `appendEvent` → `uow.get(C.events, id)` (มีแล้ว throw) → `uow.create(...)`; `findEventByRequestId` → `uow.get(C.events, \`${requestId}-0\`)` (อ่าน document ไม่ใช่ query เพื่อให้ Firestore ล็อก); `getEventsByDate` → query `date ==` แล้วเรียง
  - `seedMoneyTransfer` เขียน `data.events ?? []`; `seedTestData` อ่าน `money-transfer-events.json` (ไม่มีไฟล์ = `[]`)
- [ ] **Step 4: Verify** — `npm test -- tests/unit/server/moneyTransferRepository.contract.spec.ts tests/unit/server/seed.contract.spec.ts` แล้ว `npm run test:emulator` Expected: PASS ทั้ง JSON และ Firestore
- [ ] **Step 5: Commit** — `feat(mt): append-only day events in the Money Transfer repository (R1)`; ติ๊กตาราง

---

### งาน 3: Events ใน Bill Payment repository

**Files:** `server/repositories/bill-payment-{json,firestore}.repository.ts`, `types/bill-payment.ts` (`IBillPaymentRepository extends FinanceEventStore`), `server/repositories/seed.ts`; Test: `tests/unit/server/billPaymentRepository.contract.spec.ts`, `seed.contract.spec.ts`

**Interfaces:**
- Consumes: งาน 1, `FirestoreUnitOfWork.create` (งาน 2)
- Produces: `BILL_PAYMENT_COLLECTIONS.events = 'bpEvents'`, ไฟล์ `bill-payment-events.json`, `BillPaymentSeedData.events?`

- [ ] **Step 1–5:** เหมือนงาน 2 ทุกข้อ (เทสต์ชื่อเดียวกัน) กับ BP; Commit `feat(bp): append-only day events in the Bill Payment repository (R1)`; ติ๊กตาราง
- [ ] **🛑 จุดตรวจ B:** ยืนยันว่า `npm run test:emulator` ผ่านทั้งสองบริการ (รวม concurrent + rollback) แล้วหยุดให้ผู้ตรวจดู `firestore-unit-of-work.ts` และ events ในทั้ง 4 repository

---

### งาน 4: ลำดับเวลาเงินเคลื่อน

**Files:**
- Create: `utils/finance-order.ts`
- Modify: `utils/money-transfer-balance.ts` (`effectiveTime` → `occurrenceTime`), `server/repositories/bill-payment-flows.ts` (`recalculatedBalance`; import relative `../../utils/finance-order`), `types/repositories.ts` + `types/bill-payment.ts` (ฟิลด์ใหม่)
- Test: `tests/unit/utils/finance-order.spec.ts` (ใหม่), `tests/unit/utils/money-transfer-balance.spec.ts`, `tests/unit/server/billPaymentFlows.spec.ts` (ใหม่)

**Interfaces:**
- Produces:
  ```ts
  // ฟิลด์ optional ใหม่บนรายการ MT และ BP (ข้อมูลเก่าไม่มี)
  occurredAt?: string; enteredAt?: string; editCount?: number; lastEditedAt?: string
  // utils/finance-order.ts
  export interface Occurrable { id: string; occurredAt?: string; enteredAt?: string; completedAt?: string | Date; timestamp?: string; createdAt?: string | Date; datetime?: string | Date }
  export function occurrenceTime(t: Occurrable): string   // occurredAt ?? completedAt ?? timestamp ?? createdAt ?? datetime ?? ''
  export function entryTime(t: Occurrable): string        // enteredAt ?? createdAt ?? timestamp ?? ''
  export function compareByOccurrence(a: Occurrable, b: Occurrable): number
  export function sortByOccurrence<T extends Occurrable>(list: readonly T[]): T[]
  ```

- [ ] **Step 1: Write the failing tests** — ยืนยัน**ลำดับ id** ไม่ใช่แค่ยอดรวม:
  - `sortByOccurrence`: A (`timestamp 10:00`, `occurredAt 10:30`), B (`timestamp 10:05`, `occurredAt 10:05`) → `['B','A']`
  - เวลาเกิดเท่ากัน → `enteredAt` ก่อนมาก่อน; เท่ากันอีก → `id`
  - ข้อมูลเก่า: MT ไม่มี `occurredAt` → ใช้ `completedAt`; BP ไม่มี → ใช้ `timestamp`
  - BP `recalculatedBalance` กับ A, B ข้างบน → ยอดสุดท้ายถูกต้อง และ `computeBalanceImpacts` ของ MT ให้ before → after ของแถวตามลำดับ B ก่อน A
- [ ] **Step 2: Run to verify fail** — `npm test -- tests/unit/utils tests/unit/server/billPaymentFlows.spec.ts`
- [ ] **Step 3: Implement**
- [ ] **Step 4: Verify** — `npm test` Expected: PASS
- [ ] **Step 5: Commit** — `feat(finance): one occurrence order for MT and BP (R1)`; ติ๊กตาราง

---

### งาน 5: Route test harness + การตอบคำขอซ้ำ

**Files:**
- Create: `tests/unit/server/routes/harness.ts`, `tests/unit/server/routes/mtCreateReplay.spec.ts`
- Modify: `server/api/money-transfer/transactions/index.post.ts` (route แรกที่ใช้สัญญาเต็ม เป็นต้นแบบให้งาน 6/7)

**Interfaces:**
- Consumes: งาน 1–4
- Produces:
  ```ts
  // tests/unit/server/routes/harness.ts
  export async function setupRouteHarness(opts: { user: { uid: string; name: string; roles: string[] } }):
    Promise<{ dataDir: string; mt: MoneyTransferJsonRepository; bp: BillPaymentJsonRepository; cleanup(): Promise<void> }>
  export async function callRoute(modulePath: string, req: { params?: Record<string,string>; body?: unknown; query?: Record<string,string>; headers?: Record<string,string> }):
    Promise<{ status: number; body: any }>   // แปลง error ที่มี statusCode เป็น { status, body: { message } }
  ```
  harness ใช้ `vi.stubGlobal` กับ `defineEventHandler` (คืนฟังก์ชันเดิม), `readBody`, `getRouterParam`, `getQuery`, `getHeader`, `setResponseStatus`, `createError`; `vi.mock('~/server/utils/serverAuth')` คืนผู้ใช้จาก opts; `vi.mock('~/server/utils/repositories')` คืน JSON repository บนโฟลเดอร์ชั่วคราว
- **สัญญาคำขอซ้ำ (ใช้กับทุก write route ในงาน 6/7):** ภายใน unit ก่อนเขียนอะไร: `const hit = await replayIfDuplicate(repo, requestId, requestHash, replay)`; `if (hit !== undefined) return hit` โดย `replay` คืน**คำตอบรูปเดียวกับทางสำเร็จของ route นั้น** (เช่น POST transactions → `{ success: true, data: <รายการตาม first.entity.id> }`, opening → `{ success: true, data: <balance ของวัน> }`, DELETE → `{ success: true, message }`) — `command` ของลายนิ้วมือ = `'<service>:<route key>'` เช่น `'mt:transactions/index.post'`, `targetId` = id รายการ หรือ date, `payload` = body ที่ผ่าน zod แล้ว**และคัดเหลือเฉพาะฟิลด์ที่ route ใช้** (รวม `editReason` / `statusNote` / `notes` เมื่อเป็นส่วนของคำสั่ง) เพื่อให้คำขอซ้ำที่ต่างกันแค่ฟิลด์ส่วนเกินได้ผลเดิม
- **ข้อแนะนำจากจุดตรวจ A (Codex, 11 ธ.ค. 2569):** (1) POST สร้างรายการใช้ `targetId` ที่คงเดิมเมื่อ retry = วันที่ของรายการ (ไม่ใช่ id ที่ server สร้าง) (2) `newFinanceEvent` ไม่ปิดบังให้เอง — route ต้องเรียก `maskForEvent` กับทั้ง `before` และ `after` และ handler test ต้อง**อ่าน event ที่บันทึกจริง**แล้วตรวจการปิดบังทั้งสองฝั่ง (3) หน้าเว็บสร้าง requestId ครั้งเดียวต่อการยืนยันและใช้ค่าเดิมทุกครั้งที่ retry (งาน 8) — header ที่หายหรือผิดรูป server จะสร้าง id ใหม่ จึงจับคำขอซ้ำไม่ได้

- [ ] **Step 1: Write the failing handler tests** (`mtCreateReplay.spec.ts`)
  - POST เดิมสองครั้งด้วย `X-Request-Id` เดียวกันและ body เดียวกัน → ครั้งที่สองได้ status เท่าครั้งแรก (201) และ `data.id` เดียวกัน; repo มีรายการเดียว และ event `txn.created` ชิ้นเดียว
  - id เดียวกันแต่ `amount` ต่าง → 409 และไม่มีรายการที่สอง
  - id ต่างกันสองค่า body เท่ากัน → สองรายการ (ตั้งใจทำสองรายการ)
  - ส่ง `recordedBy: 'someone-else'` → รายการเก็บ `recordedBy` เป็น uid จาก token
- [ ] **Step 2: Run to verify fail** — `npm test -- tests/unit/server/routes`
- [ ] **Step 3: Implement** harness และสัญญาใน `transactions/index.post.ts` (event `txn.created` after `maskForEvent({ transactionType, amount, commission, status })`; `enteredAt = now`; สร้างเป็น completed → `occurredAt = now`)
- [ ] **Step 4: Verify** — `npm test` (รวม guard test) Expected: PASS
- [ ] **Step 5: Commit** — `test(finance): route handler harness; request replay contract on MT create (R1)`; ติ๊กตาราง

---

### งาน 6: Route ของ Money Transfer

**Files:**
- Modify: `server/api/money-transfer/transactions/{[id].put,[id].delete}.ts`, `transactions/[id]/{complete.post,status.put}.ts`, `balances/opening.post.ts`, `summaries/[date]/{complete-step1,complete-step2,audit,approve}.post.ts`, `components/money-transfer/TransactionForm.vue`
- Test: `tests/unit/server/routes/mtRoutes.spec.ts`

**Interfaces:**
- Consumes: harness + สัญญาคำขอซ้ำ (งาน 5), งาน 1–4
- Produces: `PUT transactions/[id]` รับ `editReason?: string`

| Route | Event (`entity`) | `before` → `after` / `reason` | ฟิลด์รายการ |
|---|---|---|---|
| `[id]` PUT | `txn.edited` เมื่อ `editChanges(existing, validated, MT_EDIT_FIELDS) !== null` | `maskForEvent` ของค่าที่เปลี่ยน; `reason = editReason` | ไม่ใช่ draft: `assertEditReason`, `editCount + 1`, `lastEditedAt = now`; ไม่เปลี่ยน → ไม่มี event ไม่เพิ่ม count |
| `[id]/complete` POST | `txn.completed` | after `{ status: 'completed', occurredAt }` | `occurredAt = now` |
| `[id]/status` PUT | `txn.status_changed` | before `{status}` after `{status}`; `reason = statusNote` | ใช้ `assertStatusTransition`; on_hold → completed: `occurredAt = now` |
| `[id]` DELETE | `txn.draft_deleted` | before `{ transactionType, amount }` | `assertDeletable` |
| `balances/opening` POST | `opening.set` (ครั้งแรก) / `opening.edited` (มียอดอยู่แล้ว) (entity day, id = date) | before `{ amount, source }` ของยอดเดิม (ถ้ามี) → after `{ amount, source }` | — |
| `complete-step1` / `complete-step2` | `day.step1_completed` / `day.step2_completed` | after `{ workflowStatus }` (+ step2 `differences.total`) | — |
| `audit` POST | `audit.submitted` หรือ `day.sent_back` | after `{ outcome }`; `reason = notes` | — |
| `approve` POST | `day.approved` หรือ `day.sent_back` | after `{ decision }`; `reason = notes` | — |

ทุกแถว: `actorUid = authUser.uid`, `actorName = authUser.name ?? authUser.uid`, `service = 'mt'` และสัญญาคำขอซ้ำของงาน 5

- [ ] **Step 1: Write the failing handler tests** (`mtRoutes.spec.ts`)
  - แก้รายการ completed โดยไม่มี `editReason` → 400; มี → `editCount` 1 และ event `txn.edited` มี before/after; `accountNumber` ใน event ถูกปิดบัง
  - PUT ค่าเดิมทั้งหมด → ไม่มี event, `editCount` ไม่เปลี่ยน
  - ตั้งยอด 10,000 แล้วแก้เป็น 12,000 → event ที่สองเป็น `opening.edited` before 10,000 after 12,000 และ replay ได้ `data` เป็น balance
  - ลบรายการ completed → 422
  - `day.sent_back` เมื่อ audit ส่งคืน พร้อม `reason`
- [ ] **Step 2: Run to verify fail** — `npm test -- tests/unit/server/routes/mtRoutes.spec.ts`
- [ ] **Step 3: Implement** ตามตาราง; `TransactionForm.vue` (MT): แก้รายการ completed / on_hold แสดง `BaseTextarea` "เหตุผลการแก้ไข" บังคับเมื่อมีค่าเปลี่ยน ส่ง `editReason`
- [ ] **Step 4: Verify** — `npm test` + `npm run lint` Expected: PASS
- [ ] **Step 5: Commit** — `feat(mt): day events, edit reason and occurrence time in MT routes (R1)`; ติ๊กตาราง

---

### งาน 7: Route ของ Bill Payment + BUG-062

**Files:**
- Modify: `server/api/bill-payment/transactions/{index.post,[id].put,[id].delete}.ts`, `transactions/[id]/{complete.post,status.put}.ts`, `balances/opening.post.ts`, `summaries/[date]/{complete-step1,complete-step2,audit,approve}.post.ts`, `components/bill-payment/{TransactionForm,ManagerRecordingSection}.vue`
- Test: `tests/unit/server/routes/bpRoutes.spec.ts`

**Interfaces:** Consumes งาน 1–5; ตารางเดียวกับงาน 6 (`service = 'bp'`, `BP_EDIT_FIELDS`) บวก:
- **`[id]` DELETE:** `assertDeletable` (BUG-062)
- **`[id]` PUT:** zod schema (ตอนนี้รับ body ทั้งก้อน): `transactionType`, `billType`, `amount` (`nonnegative`), `commission`, `customerName`, `notes`, `status` (`completed | on_hold | cancelled`), `statusNote`, `editReason` — ฟิลด์อื่นถูกตัด (`date`, `recordedBy`, `recordedAt`, `timestamp` ที่ฟอร์มส่งมาถูกทิ้ง); `status` ต่างจากเดิม → `assertStatusTransition` + event `txn.status_changed` (seq ถัดจาก `txn.edited`); draft คงเป็น draft
- **`[id]/status` PUT:** ตัด `'draft'` ออกจาก enum + `assertStatusTransition`
- **`complete` / on_hold → completed:** `occurredAt = now`

- [ ] **Step 1: Write the failing handler tests** (`bpRoutes.spec.ts`)
  - **แก้ผ่าน payload ของฟอร์มจริง** (`{ date, transactionType, billType, amount, commission, customerName, status, statusNote, notes, recordedBy, recordedAt, editReason }` ตาม `ManagerRecordingSection.handleFormSubmit`) → สำเร็จ และ `date` / `recordedBy` เดิมไม่เปลี่ยน
  - ลบรายการ completed → 422; ลบ draft → สำเร็จ + event `txn.draft_deleted`
  - PUT `status: 'draft'` กับรายการ completed → 400 (zod) และ `status.put` `draft` → 400
  - completed → on_hold ผ่าน PUT → event `txn.status_changed`
  - replay POST สร้างรายการ → หนึ่งรายการ หนึ่ง event
- [ ] **Step 2: Run to verify fail** — `npm test -- tests/unit/server/routes/bpRoutes.spec.ts`
- [ ] **Step 3: Implement**; ฟอร์ม BP ช่อง "เหตุผลการแก้ไข" แบบ MT และ `handleFormSubmit` ส่ง `editReason`
- [ ] **Step 4: Verify** — `npm test` + `npm run lint` Expected: PASS
- [ ] **Step 5:** แถว BUG-062 ใน `TESTING_PLAN.md` → "🔧 แก้แล้ว (R1) — รอทดสอบ"
- [ ] **Step 6: Commit** — `feat(bp): day events; delete drafts only and validate edits (BUG-062) (R1)`; ติ๊กตาราง

---

### งาน 8: API ไทม์ไลน์, requestId ฝั่งหน้าเว็บ, store

**Files:**
- Create: `server/api/{money-transfer,bill-payment}/summaries/[date]/events.get.ts`, `composables/useRequestIds.ts`
- Modify: `stores/money-transfer.ts`, `stores/bill-payment.ts`, components ที่เรียก write action ของทั้งสองบริการ (`ManagerRecordingSection`, `CashVerificationSection`, `AuditorReviewSection`, `OwnerApprovalSection`, modal ตั้งยอดเริ่มต้น)
- Test: `tests/unit/composables/useRequestIds.spec.ts`, `tests/unit/billPaymentStore.spec.ts`, เทสต์ store MT (สร้างถ้ายังไม่มี)

**Interfaces:**
- Consumes: `repo.getEventsByDate` (งาน 2/3), สัญญาคำขอซ้ำ (งาน 5)
- Produces:
  - `GET /api/{money-transfer,bill-payment}/summaries/[date]/events` → `{ success: true, data: FinanceEvent[] }` (`await requireServerAuth(event)` ก่อน `try`; ไม่ใช้ `runInTransaction`)
  - `useRequestIds()` → `{ take(key: string): string; done(key: string): void }` — `take` คืนค่าเดิมของ key จนกว่าจะ `done` (key เช่น `'create'`, `'complete:<txnId>'`, `'opening:<date>'`, `'step1:<date>'`)
  - ทุก write action ของทั้งสอง store รับ `requestId?: string` (พารามิเตอร์สุดท้าย หรือ field ใน options) แล้วส่งเป็น header `X-Request-Id`; component เรียก `take(key)` ตอนยืนยัน, `done(key)` เมื่อสำเร็จ; ระหว่างรอผลปุ่มอยู่ในสถานะ `:loading` (กดซ้อนไม่ได้)
  - store ใส่รายการที่ได้กลับแบบ **upsert ตาม id** (ไม่ `push` ซ้ำ)
  - state `dayEvents: FinanceEvent[]`, action `fetchDayEvents(date: string): Promise<FinanceEvent[]>` ชื่อเดียวกันทั้งสอง store
  - `plugins/apiFetch.client.ts` ไม่สร้าง requestId เอง (คง header ที่ผู้เรียกใส่)

- [ ] **Step 1: Write the failing tests**
  - `useRequestIds`: `take('a')` สองครั้งได้ค่าเดียวกัน; หลัง `done('a')` ได้ค่าใหม่; key ต่างกันได้ค่าต่างกัน; ค่าตรง `/^[A-Za-z0-9-]{8,64}$/`
  - store: `createTransaction(data, 'req-12345678')` ส่ง header `X-Request-Id: req-12345678`; ได้คำตอบรายการ id เดิมสองครั้ง → `transactions` มีแถวเดียว
  - store: `fetchDayEvents('2026-03-12')` เรียก `/api/bill-payment/summaries/2026-03-12/events` และเก็บใน `dayEvents`
- [ ] **Step 2: Run to verify fail** — `npm test -- tests/unit/composables tests/unit/billPaymentStore.spec.ts`
- [ ] **Step 3: Implement** — route, composable, store, และต่อสาย component (ตรวจ store ก่อนเรียก method — ชื่อต่างกันระหว่าง MT/BP ตาม `CLAUDE.md`)
- [ ] **Step 4: Verify** — `npm test` (guard "every API route" ต้องผ่านกับ route ใหม่) + `npm run lint`
- [ ] **Step 5: Commit** — `feat(finance): per-confirmation request ids, events API, fetchDayEvents (R1)`; ติ๊กตาราง

---

### งาน 9: หน้าจอไทม์ไลน์ + ป้าย "แก้ไขแล้ว"

**Files:**
- Create: `components/shared/DayTimeline.vue`, `components/shared/EditedBadge.vue`, `utils/finance-event-labels.ts`
- Modify: `components/{money-transfer,bill-payment}/ManagerRecordingSection.vue` (ป้ายในตาราง), `pages/finance/{money-transfer,bill-payment}-service/index.vue` (ส่วน "ประวัติของวัน")
- Test: `tests/unit/components/shared/{DayTimeline,EditedBadge}.spec.ts`, `tests/unit/utils/finance-event-labels.spec.ts`

**Interfaces:**
- Consumes: `FinanceEvent` (งาน 1), `dayEvents` / `fetchDayEvents` (งาน 8)
- Produces:
  - `<EditedBadge :edit-count>` แสดง "แก้ไขแล้ว" เมื่อ `editCount > 0` เท่านั้น, emit `click`
  - `<DayTimeline :events :entity-id?>` เรียงตามที่ได้รับ แต่ละแถว: `formatThaiDateTime(at)` · `actorName` · `eventLabel(type)` · "ชื่อฟิลด์: เดิม → ใหม่" · เหตุผล; ค่า `'[changed]'` แสดงเป็น "มีการเปลี่ยน"; `entityId` กรองเฉพาะรายการนั้น; ว่าง → `EmptyState` "ยังไม่มีประวัติ"
  - `eventLabel(type: FinanceEventType): string`, `fieldLabel(field: string): string` (ไม่รู้จัก → ชื่อเดิม)

- [ ] **Step 1: Write the failing tests**
  - `EditedBadge`: 0 / undefined → ไม่ render; 2 → "แก้ไขแล้ว"; คลิก emit
  - `DayTimeline`: `txn.edited` before `{amount:5000}` after `{amount:500}` reason "พิมพ์ผิด" → มี "จำนวนเงิน", "5,000", "500", "พิมพ์ผิด" และปี พ.ศ.; `accountName: '[changed]'` → "มีการเปลี่ยน" ไม่มีชื่อจริง; `entity-id` กรอง; `[]` → "ยังไม่มีประวัติ"
  - `eventLabel` มีข้อความครบทุกค่าของ `FinanceEventType` (วนตรวจ); `'day.sent_back'` → "ส่งคืนแก้ไข"
- [ ] **Step 2: Run to verify fail** — `npm test -- tests/unit/components/shared tests/unit/utils/finance-event-labels.spec.ts`
- [ ] **Step 3: Implement** — คลิกป้ายเปิด `BaseModal` + `DayTimeline` กรองด้วย id รายการ; หน้า service ใส่ `CollapsibleSection` "ประวัติของวัน" (ปิดเป็นค่าเริ่มต้น) ใต้ role sections สำหรับทุก role เรียก `fetchDayEvents(date)` ตอนเปิดและหลังทุก action ที่สำเร็จ
- [ ] **Step 4: Verify** — `npm test` + `npm run lint` + `npm run type-check`
- [ ] **Step 5: Commit** — `feat(finance): day timeline and edited badge on MT and BP pages (R1)`; ติ๊กตาราง

---

### งาน 10: CI, เอกสาร, manual test

**Files:** `.github/workflows/pr-check.yml`, `docs/DEVELOPMENT/CI_CD.md`, `CLAUDE.md`, `docs/TECHNICAL/{API_ENDPOINTS,FIREBASE,STATE_MANAGEMENT_ARCHITECTURE}.md`, `server/repositories/README.md`, `docs/PROGRESS/TESTING_PLAN.md`, `docs/DEVELOPMENT/FINANCE_WORKFLOW_REDESIGN_DESIGN.md`

- [ ] **Step 1:** `pr-check.yml` เพิ่ม step `Unit tests` → `npm test` หลัง Type check
- [ ] **Step 2: เอกสาร**
  - `CLAUDE.md`: CI รัน `npm test` แล้ว (ยังต้องรัน `test:emulator` เองเมื่อแตะ repository); Finance services: events, `X-Request-Id` + `useRequestIds`, `editReason`, ลบได้เฉพาะ draft, การปิดบังข้อมูลใน events
  - `API_ENDPOINTS.md`: route events, header, คำตอบซ้ำ/409, `editReason`, BP PUT schema, BP status ไม่รับ `draft`
  - `FIREBASE.md` + `server/repositories/README.md`: `mtEvents` / `bpEvents`, `tx.create`, id `-0`, ไฟล์ JSON events (ไฟล์เสีย = หยุดเขียน), JSON ไม่ทน process หยุดกลางการเขียนหลายไฟล์
  - `STATE_MANAGEMENT_ARCHITECTURE.md`: `requestId` ใน write action, upsert, `dayEvents` / `fetchDayEvents`
  - design doc ข้อ 4.3 / 5.4: event type ชั่วคราวของ R1, `requestHash`, `findEventByRequestId` อ่าน id `-0`, การปิดบังข้อมูล
- [ ] **Step 3:** `TESTING_PLAN.md` แถว manual test "Finance redesign R1" (MT + BP):
  - A: workflow เดิมจนอนุมัติได้ (MT 1 วัน + BP 1 วัน)
  - B: แก้รายการที่สำเร็จแล้ว → ต้องใส่เหตุผล, ป้าย "แก้ไขแล้ว", ไทม์ไลน์แสดงก่อน → หลัง; แก้ยอดเริ่มต้น 10,000 → 12,000 เห็นทั้งสองค่า
  - C: ลบ draft แล้วไทม์ไลน์ยังมีเหตุการณ์
  - D: BP ลบหรือเปลี่ยนรายการที่สำเร็จแล้วเป็น draft ไม่ได้ (BUG-062)
  - E: ดับเบิลคลิกปุ่มบันทึก / "ดำเนินการ" → ไม่ซ้ำ; ทำสองรายการยอดเท่ากันติดกัน → ได้สองรายการ; replay คำขอจาก DevTools (Copy as fetch) → ไม่ซ้ำ; แก้ body แล้ว replay → 409
  - F: ทุก role เปิด "ประวัติของวัน" ได้ และ**ไม่เห็นเลขบัญชีเต็มหรือชื่อ** ในไทม์ไลน์ (เห็น `••••1234` / "มีการเปลี่ยน")
- [ ] **Step 4: Verify ทั้งหมด** — `npm test`, `npm run test:emulator`, `npm run lint`, `npm run type-check`, `npm run build` Expected: ผ่านทั้งหมด
- [ ] **Step 5: Commit** — `ci: run unit tests in PR Check; docs for the R1 day timeline`; ติ๊กตาราง
- [ ] **🛑 จุดตรวจ C:** หยุดให้ผู้ตรวจดูทั้ง branch (เส้นทาง ฟอร์ม → store → route → repository) ก่อนเปิด PR; Owner ทำ manual test A–F; เปิด PR หลังผ่าน

---

## Self-Review (ทำแล้ว)
- **Spec coverage (design ข้อ 7 แถว R1 + ผลตรวจ Codex):** events + contract + seed → งาน 2/3; requestId ต่อการยืนยัน + ลายนิ้วมือ + คำตอบรูปเดิม + 409 → งาน 1/5/8; ไฟล์เสียไม่ทับ → งาน 2/3; handler test → งาน 5/6/7; ลำดับ id จริง → งาน 4; opening ก่อน → หลัง → งาน 6/7; ข้อมูลระบุตัวตน → Global Constraints + งาน 1/9 + manual F; emulator ก่อนขยาย → จุดตรวจ B; `editCount` + เหตุผล → งาน 1/6/7; BUG-062 ทั้งลบและกลับเป็น draft → งาน 1/7; ไทม์ไลน์ + ป้าย → งาน 9; CI → งาน 10
- **Type consistency:** `FinanceEvent`, `requestHash`, `appendEvent`, `getEventsByDate`, `findEventByRequestId`, `replayIfDuplicate`, `sortByOccurrence`, `useRequestIds().take/done`, `fetchDayEvents`, `dayEvents`, `editReason`, `editCount` ใช้ชื่อเดียวกันทุกงาน
