# เอกสารออกแบบ: Finance Workflow Redesign (MT + BP)

> **สถานะ:** 📝 รอ Owner อนุมัติ (Claude Code, 11 ธ.ค. 2569)
> **ความต้องการ:** [`docs/REQUIREMENTS/FINANCE_WORKFLOW_REDESIGN.md`](../REQUIREMENTS/FINANCE_WORKFLOW_REDESIGN.md) (ข้อ 3.1–3.12) เอกสารนี้อ้างข้อในนั้นแทนการเขียนซ้ำ
> **ทางเลือกที่พิจารณา:** [`FINANCE_WORKFLOW_REDESIGN_BUILD_OPTIONS.md`](FINANCE_WORKFLOW_REDESIGN_BUILD_OPTIONS.md) พร้อมผลตรวจของ Codex
> เครื่องหมาย **[Claude]** คือการตัดสินใจของผู้เขียนที่ Owner ยังไม่ได้ยืนยันโดยตรง ผู้สร้างเปลี่ยนได้ถ้ามีเหตุผล แต่ต้องบันทึกไว้

---

## 1. เป้าหมายและเหตุผล

ร้านทำงานทุกวัน แต่ Auditor ทำงาน 4 วันต่อสัปดาห์ workflow เดิมทำให้ (1) ความผิดพลาดในวันหนึ่งลามไปทุกวันถัดไปผ่านยอดยกที่คำนวณ (2) การส่งคืนแก้ไขเปิดวันเก่าและทำงานซ้ำ (3) Manager แก้ข้อผิดพลาดที่เห็นตอนนับเงินไม่ได้เพราะถูกล็อกที่ Step 1 แล้ว และ (4) ไม่มีร่องรอยการแก้ไขให้ตรวจ

**ความสำเร็จ** คือ:
- Manager หาและแก้ข้อผิดพลาดได้ในวันนั้นก่อนปิดวัน
- ความผิดพลาดที่หลุดไปถูกขังไว้ในวันเดียว พร้อมสาเหตุที่อ่านได้
- Auditor และ Owner ตัดสินใจได้จากข้อมูลในระบบโดยไม่ต้องส่งวันกลับ
- ทุกการเปลี่ยนแปลงมีร่องรอยที่แก้ไม่ได้

### ไม่ทำในงานนี้ (non-goals)
- Daily Sales (FLOW 1) คงกติกาเดิม แค่ต้องไม่พัง
- ยืม/คืนเงินสดจากยอดขาย (`DRAFT_QUEUE_AND_CASH_LOAN.md` PR 2) ทำหลังงานนี้
- คอลัมน์สรุปในหน้า History และ Dashboard
- ระบบถามตอบระหว่าง Owner กับพนักงาน (ตัดออกตามข้อ 3.8)

### ห้ามเกิด (anti-goals) แม้ระบบจะทำงานได้ก็ถือว่าล้มเหลว
- ใครก็ตามแก้รายการหรือตัวเลขของวันที่ปิดแล้ว ผ่านทางใดก็ตาม
- เหตุการณ์ในไทม์ไลน์ถูกแก้ ลบ หรือเกิดซ้ำจากการกดซ้ำ
- MT กับ BP มีกติกาของวันต่างกัน
- ข้อมูลทดสอบหรือเหตุการณ์ที่แต่งขึ้นแสดงเป็นข้อมูลจริง
- Auditor รับรองวันที่ข้อมูลเปลี่ยนไปหลังจากที่ตนเปิดอ่าน

---

## 2. ข้อจำกัด
- ทำก่อน launch plan PR 6 · ทุก PR ทำทั้ง MT และ BP · แอปใช้งานได้ครบ workflow หลังแต่ละ PR · ทุก PR ต้องผ่าน manual test ก่อนขึ้น `main`
- กฎเดิมใน `CLAUDE.md` ยังใช้ทั้งหมด: `requireServerRole` ก่อน `try`, `runInTransaction` พร้อมการเช็กสถานะวันภายใน unit, ผู้ทำมาจาก token, `getApiFetch()`, วันที่แสดงเป็น dd/mm/พ.ศ.
- Repository สองชุด (JSON + Firestore) ต้องมีพฤติกรรมเหมือนกัน (contract test)

---

## 3. วิธีที่เลือก (สรุปจากเอกสารทางเลือก)

| # | เรื่อง | ที่เลือก | เหตุผลสั้น |
|---|---|---|---|
| 1 | ไทม์ไลน์ | Collection แยกแบบเขียนต่อท้ายอย่างเดียว `mtEvents` / `bpEvents` | ไม่ทำให้ summary ชนกัน, draft ที่ลบยังมีร่องรอย, แก้ไม่ได้โดยออกแบบ |
| 2 | ส่วนต่าง สาเหตุ ผลตรวจ | อยู่ใน summary ของวัน | ข้อมูลเล็ก อ่านพร้อมกัน เปลี่ยนไม่บ่อย |
| 3 | MT กับ BP | "Finance Day" ร่วมกัน ส่วนประเภทรายการและสูตรยอดแยกตามบริการ | บังคับให้ MT และ BP เหมือนกันโดยโครงสร้าง จังหวะดีเพราะต้องเขียนใหม่อยู่แล้ว |
| 4 | ชื่อสถานะ | เปลี่ยนทีเดียวใน R2b | ข้อมูลเก่าถูกลบ ไม่ต้องรองรับสองแบบ |
| 5 | PR | R1 → R2a → R2b → R3 / R4 | R2b ต้องพาวันไปถึงการอนุมัติด้วยกฎใหม่ได้ครบ |

ทางเลือกที่ไม่เลือก: เก็บ events เป็น array ใน summary (ชนกันใน Firestore transaction และเสี่ยงหายตอนแทนที่ทั้ง document), แก้ MT และ BP แยกกันเหมือนเดิม (ฟีเจอร์ใหม่จะเริ่มต่างกันอีก), รวมเป็นบริการเดียว (ใหญ่เกินไป บริการต่างกันจริง)

---

## 4. แบบข้อมูล

### 4.1 Summary ของวัน (`types/finance-day.ts`, ใช้ร่วมกัน)
เก็บใน `mtSummaries/{date}` และ `bpSummaries/{date}` เหมือนเดิม แต่ใช้รูปแบบใหม่ร่วมกัน แทน `step1.*` / `step2.*` (MT) และ `step1*` / `step2*` (BP)

```ts
type FinanceService = 'mt' | 'bp'
type FinanceDayStatus =
  | 'recording' | 'closed' | 'closed_with_differences'
  | 'audited' | 'audited_with_issues' | 'approved' | 'approved_with_notes'

interface FinanceDaySummary {
  date: string                 // วันบริการ YYYY-MM-DD ตามเวลาไทย
  service: FinanceService
  status: FinanceDayStatus
  version: number              // +1 ทุกครั้งที่ summary เปลี่ยน ใช้ตรวจข้อมูลเก่า (ข้อ 5.4)
  opening?: {
    amount: number
    source: 'carryover' | 'manual'
    comparedWith?: { date: string; bankActual: number }  // วันที่ใช้เทียบตอนตั้ง (ไม่มีถ้าวันก่อนยังไม่ปิด)
    setAt: string; setBy: string; setByName: string
    note?: string
  }
  close?: {
    bankReferenceAt: string    // วันที่และเวลาของยอดธนาคารที่ใช้อ้างอิง (ข้อ 3.2, 5.7)
    bankReferenceReason?: string // บังคับเมื่อแก้จากค่าเริ่มต้น
    bankActualSource: 'app' | 'paper' | 'statement'  // ที่มาของยอด (5.7)
    closedAt: string           // server กำหนด
    closedBy: string; closedByName: string
    bankActual: number         // ยอด ณ bankReferenceAt (0 ≠ ไม่กรอก)
    cashCounted: Record<string, number>   // ชื่อช่องตามบริการ
    expected: { bank: number; cash: Record<string, number> }  // ค่าที่ใช้ตอนปิด เก็บไว้ ไม่คำนวณใหม่
  }
  differences: FinanceDifference[]
  causes: FinanceCause[]
  audit?: {
    at: string; by: string; byName: string
    outcome: 'audited' | 'audited_with_issues'
    statementBalance: number   // ③ ณ bankReferenceAt
    cashCounted: Record<string, number>
    flaggedTransactionIds: string[]
    verdicts: Record<string /* differenceId */, { verdict: 'agree' | 'disagree'; note?: string }>
    notes?: string
  }
  approval?: {
    at: string; by: string; byName: string
    decision: 'approved' | 'approved_with_notes'
    note?: string              // บังคับเมื่อ approved_with_notes
  }
}

interface FinanceDifference {
  id: string
  kind: 'opening' | 'next_opening' | 'bank' | 'statement' | `cash:${string}`
  expected: number; actual: number; diff: number
  sourceDate?: string          // วันคู่กันของ opening / next_opening
}

interface FinanceCause {
  id: string
  differenceIds: string[]      // หนึ่งสาเหตุอธิบายได้หลายส่วนต่าง
  category: 'wrong_amount' | 'missing_transaction' | 'bank_after_hours'
          | 'cash_short' | 'cash_over' | 'other'
  transactionId?: string; correctAmount?: number
  text?: string                // บังคับเมื่อ other
  proposedBy: 'manager' | 'auditor'
  by: string; byName: string; at: string; updatedAt?: string
}
```

- ส่วนต่าง `opening` คือยอดเริ่มต้นเทียบยอดจริงของวันก่อนที่ปิดแล้ว ส่วน `next_opening` คือกรณีปิดวันที่ค้างหลังจากวันถัดไปตั้งยอดเริ่มต้นไปแล้ว (ข้อ 3.12) ส่วนต่าง `statement` สร้างโดย Auditor เมื่อ ② ≠ ③
- สถานะ 🟡 / 🟢 ของส่วนต่างคำนวณจากว่ามีสาเหตุผูกอยู่หรือไม่ ไม่เก็บซ้ำ (Owner ตกลง 11 ธ.ค.)
- ยอดเริ่มต้นย้ายมาอยู่ใน summary (`opening`) เป็นแหล่งเดียว ส่วน `mtBalances` / `bpBalances` เก็บเฉพาะยอดคำนวณปัจจุบันของบริการ (ตัด `openingBalance*` ออก)

### 4.2 รายการ (เพิ่มฟิลด์ ทั้ง MT และ BP)
| ฟิลด์ | ความหมาย |
|---|---|
| `occurredAt` | เวลาที่เงินเคลื่อน ตั้งโดย server ตอนกด "ดำเนินการ" หรือกรอกเองเมื่อคีย์ย้อนหลัง ต้องอยู่ในวันบริการ (เวลาไทย) ใช้เรียงยอดก่อนและหลังทั้ง MT และ BP |
| `enteredAt` | เวลาที่คีย์ (server) |
| `backdated?: { note }` | ป้าย "บันทึกย้อนหลัง" (R4) |
| `editCount`, `lastEditedAt` | สำหรับป้าย "แก้ไขแล้ว" โดยไม่ต้อง query events |
| BP `cashCollected` | เงินสดที่เก็บจริง = ยอดบิลปัดขึ้นเป็นจำนวนเต็ม (BUG-060) `amount` ยังเป็นยอดบิลที่ธนาคารหัก |

ลำดับเมื่อ `occurredAt` เท่ากัน: `enteredAt` แล้วตามด้วย `id`
ประเภทใหม่ (R4): `bank_fee`, `bank_interest`, `bank_other` (มีเครื่องหมาย ± และคำอธิบาย) ส่วนประเภทที่ไม่รู้จักต้องถูกปฏิเสธที่ server (400) ไม่ไปตกในทาง "โอน" แบบปัจจุบัน

### 4.3 เหตุการณ์ (`mtEvents/{id}`, `bpEvents/{id}`; JSON `*-events.json`)
```ts
interface FinanceEvent {
  id: string; service: FinanceService; date: string
  at: string                     // server
  actorUid: string; actorName: string
  requestId: string              // จากหน้าเว็บ หนึ่งค่าต่อหนึ่งการกด
  type: 'txn.created' | 'txn.edited' | 'txn.completed' | 'txn.status_changed' | 'txn.draft_deleted'
      | 'opening.set' | 'opening.edited' | 'day.closed'
      | 'cause.added' | 'cause.updated' | 'audit.submitted' | 'day.approved'
  entity: { kind: 'transaction' | 'day' | 'cause'; id: string }
  before?: Record<string, unknown>; after?: Record<string, unknown>
  reason?: string
}
```
- บันทึกเฉพาะเหตุการณ์ในข้อ 3.9 ไม่บันทึกรายการโปรดหรือการตั้งค่า
- Repository มีแค่ `appendEvents(events)` กับ `getEventsByDate(date)` ไม่มี update หรือ delete บน Firestore เขียนด้วย `tx.create()` (ล้มถ้า id ซ้ำ) แทน `tx.set()`
- `firestore.rules` ไม่เปิดให้ browser อ่าน (อ่านผ่าน API เท่านั้น เหมือนข้อมูลการเงินอื่น)

---

## 5. ฝั่ง server

### 5.1 Flow ร่วม (`server/repositories/finance-day-flows.ts`)
ฟังก์ชันล้วน รับ summary, รายการ และ "ส่วนเฉพาะของบริการ" แล้วคืนค่าที่ต้องเขียน รวมทั้ง events:
`setOpening`, `editOpening`, `closeDay`, `upsertCause`, `submitAudit`, `approve`, `attachNextOpeningDifference`

ส่วนเฉพาะของบริการ (`FinanceServiceAdapter`):
- `expected(transactions, opening)` คืน `{ bank, cash: Record<string, number> }`: MT ใช้ `transactionEffect` / `computeBalanceImpacts` (`utils/money-transfer-balance.ts`) ส่วน BP ใช้สูตรใหม่ที่แยก `amount` (ธนาคาร) กับ `cashCollected` (เงินสด)
- `cashFields`: MT `transferWithdrawal`, `serviceFee` · BP `billPayment`, `serviceFee`
- `transactionTypes` ที่ยอมรับ

### 5.2 Routes (คง path `summaries` เดิม)
| Route (MT และ BP เหมือนกัน) | Role | สถานะวันที่อนุญาต |
|---|---|---|
| `POST .../summaries/[date]/opening` (ตั้งหรือแก้) | manager | ไม่มี summary, `recording` |
| `POST .../summaries/[date]/close` (แทน `complete-step1` และ `complete-step2`) | manager | `recording` |
| `POST .../summaries/[date]/causes` (เพิ่มหรือแก้ ของ Manager) | manager | `recording`, `closed`, `closed_with_differences` |
| `POST .../summaries/[date]/audit` (รวมสาเหตุที่ Auditor เพิ่มและความเห็น) | auditor | `closed`, `closed_with_differences` |
| `POST .../summaries/[date]/approve` | owner | `audited`, `audited_with_issues` |
| `GET .../summaries/[date]/events` | ผู้ที่ login แล้ว | ทุกสถานะ |
| Route ของรายการ (`transactions/*`) | manager | `recording` เท่านั้น (ลบได้เฉพาะ draft) |

- `DAY_STATUS_RULES` ใน `financeGuards.ts` เปลี่ยนเป็น action ชุดใหม่ ได้แก่ `record`, `opening`, `close`, `cause`, `audit`, `approve`
- ลบ `requestCorrection` และ `needs_correction` ทุกที่ รวมถึง route migration เก่า `migrate-bill-payment-status.post.ts`

### 5.3 กฎยอดเริ่มต้นและวันค้าง (ข้อ 3.3, 3.12)
ตอนตั้งยอดเริ่มต้นของวัน D ให้หา P = วันล่าสุดก่อน D ที่มี summary (บริการเดียวกัน):
- **P ปิดแล้ว:** เสนอยอดยก = `P.close.bankActual` ถ้ากรอกต่างจากนั้น สร้างส่วนต่าง `opening` ใน D (`sourceDate = P`) และบันทึก `opening.comparedWith`
- **P ยังเป็น `recording`:** เตือน "P ยังไม่ปิดวัน" ให้กรอกเอง ไม่สร้างส่วนต่าง ไม่มี `comparedWith`
- **ไม่มี P:** (วันแรกของระบบ) กรอกเอง ไม่มีส่วนต่าง

ตอนปิดวัน P ให้หา N = วันแรกหลัง P ที่ตั้งยอดเริ่มต้นแล้ว ถ้า N ไม่มี `comparedWith` ให้สร้างส่วนต่าง `next_opening` ใน **P** (`sourceDate = N`) ยอดของ N ไม่ถูกแก้

ทั้งหมดทำใน unit เดียว (อ่าน P หรือ N ภายใน `runInTransaction`) และต้องมีเทสต์ทั้ง "ปิด P ก่อนเปิด N" และ "เปิด N ก่อนปิด P" ผลต้องได้ส่วนต่างครั้งเดียวเสมอ

### 5.4 กันข้อมูลเก่าและการกดซ้ำ
- **ข้อมูลเก่า:** route ที่รับรองหรือเปลี่ยนข้อมูลของวัน (`close`, `causes`, `audit`, `approve`) รับ `expectedVersion` ถ้าไม่ตรงกับ `summary.version` ภายใน unit ให้ตอบ 409 "ข้อมูลเปลี่ยนแล้ว กรุณาโหลดใหม่" โดยไม่เขียนอะไร
- **การกดซ้ำ:** ทุก write route รับ `requestId` และภายใน unit ตรวจ `events where requestId ==` ก่อน ถ้ามีแล้วให้คืนสถานะปัจจุบันโดยไม่เขียน id ของ event มาจาก `requestId` (เช่น `${requestId}:0`) ร่วมกับ `tx.create()` เป็นด่านที่สอง
- Firestore retry ภายในคำขอเดียวปลอดภัยอยู่แล้ว เพราะ callback ไม่มี side effect และ events เขียนตอน `flush()` พร้อมข้อมูลอื่น

### 5.5 กฎปุ่ม Auditor (ข้อ 3.7)
ฟังก์ชันเดียว `auditOutcome(input)` ใน `utils/finance-day-rules.ts` ใช้ทั้งหน้าจอและ server ผลเป็น `'audited_with_issues'` ถ้า: มีรายการที่ติ๊กว่าผิด หรือ ② ≠ ③ หรือมีส่วนต่างที่ไม่มีสาเหตุ หรือมี verdict `disagree` หรือเงินสดที่ Auditor นับไม่ตรงกับที่ Manager นับตอนปิดวัน (เทียบได้กับ ② ≠ ③ ฝั่งเงินสด) ไม่เข้าข้อใดเลยผลเป็น `'audited'` ถ้าผู้ใช้ขอ `audited` แต่กฎให้ `audited_with_issues` server ตอบ 422

### 5.7 วันที่และเวลาของยอดธนาคารที่ใช้อ้างอิง (Owner ตกลง 11 ธ.ค. ตรวจโดย Codex)
- ช่องในหน้าปิดวันชื่อ **"วันที่และเวลาของยอดธนาคารที่ใช้อ้างอิง"** แสดงเป็นวันและเวลาไทยคู่กับยอดที่กรอก เพราะ Auditor ต้องใช้เปิด Statement ณ เวลาเดียวกัน
- **ค่าเริ่มต้น** = เวลาปัจจุบันตอนกรอกยอด ส่วนเวลาที่กดยืนยันปิดวัน (`closedAt`) server เก็บแยกให้อัตโนมัติ (ครอบคลุมกรณีเปิดฟอร์มค้างไว้)
- **ก่อนยืนยันปิดวัน** ผู้ปิดวันแก้วันเวลาได้อิสระ **เมื่อแก้จากค่าเริ่มต้นต้องใส่เหตุผลสั้น ๆ** ข้ามวันได้ ไม่มีกฎ 30 นาที ข้อตรวจเดียวคือ**ห้ามเป็นเวลาในอนาคต**
- **หลังปิดวัน** ยอดกับวันเวลาอ้างอิงถูกล็อกเป็นคู่ เพราะเปลี่ยนเวลาอย่างเดียวก็ทำให้ผลตรวจของ Auditor เปลี่ยนได้
- **`bankActualSource`**: `app` (ดูจากแอป) / `paper` (จดไว้ตอนไฟดับหรือเน็ตล่ม) / `statement` (อ่านย้อนหลังจาก Statement ดูข้อสุดท้าย)

ตัวอย่าง (ร้านปิด 20:00 ธนาคารหักค่าธรรมเนียม 10 บาทตอน 23:00 ยอดที่ระบบคาดไว้ 48,200):
| ดูยอดเมื่อไร | กรอก | ส่วนต่างตอนปิดวัน 12/03 | ยอดเริ่มต้น 13/03 | ส่วนต่างต้นวัน 13/03 |
|---|---|---|---|---|
| 20:15 (หรือจดไว้ 20:00) แต่กดปิด 23:30 | 20:15 / 48,200 + เหตุผล | 0 | 48,190 | −10 (รายการธนาคารนอกเวลา) |
| เพิ่งเปิดแอป 23:30 | 23:30 / 48,190 (ค่าเริ่มต้น) | −10 (รายการธนาคารนอกเวลา) | 48,190 | 0 |
| ❌ ใช้เวลาผิด: กรอก 20:00 แต่ยอดที่ดูจริงตอน 23:30 คือ 48,190 | 20:00 / 48,190 | −10 | 48,190 | 0 แต่ Auditor เห็น ② 48,190 ≠ ③ 48,200 ต้องยืนยันพร้อมหมายเหตุ |

ค่าธรรมเนียมจึงนับครั้งเดียวเสมอถ้าเวลาอ้างอิงถูกต้อง ความเสี่ยงอยู่ที่การใส่เวลาผิด ซึ่ง Auditor จะจับได้จาก ② ≠ ③

**กรณีที่ช่องเวลาแก้ไม่ได้:** ถ้าเพิ่งดูยอดตอนเช้าวันที่ 13 **หลังจากมีรายการของวันที่ 13 แล้ว** ยอดในแอปรวมเงินของวันใหม่ไปด้วย ใช้แทนยอดของวันที่ 12 ไม่ได้ ข้อเสนอคือให้อ่านยอดย้อนหลังจาก Statement ณ ก่อนรายการแรกของวันใหม่ แล้วบันทึก `bankActualSource = 'statement'` กรณีนี้ ② กับ ③ มาจากแหล่งเดียวกัน การเทียบของ Auditor จึงไม่เป็นอิสระ ✅ **Owner ยอมรับวิธีนี้เป็นหลักฐานปิดวันเก่า (11 ธ.ค.)** หน้าตรวจของ Auditor แสดงป้าย "ยอดอ่านจาก Statement" เพื่อให้รู้ว่าการเทียบ ② กับ ③ ไม่เป็นอิสระ

### 5.6 JSON repository
เพิ่ม events เข้าไปใน snapshot, save และ rollback ของ `runInTransaction` ข้อจำกัดคือ JSON เป็นข้อมูลสำหรับ dev และทดสอบ: ทนต่อข้อผิดพลาดใน unit แต่**ไม่ทนต่อ process หยุดกลางการเขียนหลายไฟล์** (เขียนไว้ใน `server/repositories/README.md`)

---

## 6. ฝั่ง client
- **Stores:** `stores/money-transfer.ts` และ `stores/bill-payment.ts` ใช้ composable ร่วม `useFinanceDay(service)` สำหรับ summary, opening, close, causes, audit, approve และ events ส่วนรายการยังอยู่ใน store ของบริการ ทุก method ส่ง `requestId` (สร้างครั้งเดียวต่อการกด) และ `expectedVersion` ตั้งชื่อ method ให้เหมือนกันทั้งสอง store ในส่วนที่เขียนใหม่
- **Components ร่วม** (`components/shared/` หรือ `components/finance-day/`):
  - `OpeningBalanceCard`
  - `CloseDayPanel` (ซ่อนยอดที่ควรมีจนกว่าจะกรอก, วันเวลาของยอดธนาคารที่ใช้อ้างอิง + ที่มา)
  - `DifferenceList` (🟡 / 🟢 / "ไม่ทราบสาเหตุ" + ฟอร์มสาเหตุ)
  - `AuditPanel` (3 ตัวเลข, verdict ต่อส่วนต่าง, ปุ่มตาม `auditOutcome`)
  - `OwnerApprovalPanel` (2 ตัวเลือก ใช้ `OwnerDecisionCard` เดิมได้)
  - `DayTimeline`
  - `EditedBadge`
- **ส่วนเฉพาะของบริการ:** `TransactionForm`, รายการโปรด, ตารางรายการ, เมนู "⋯ รายการธนาคาร" (R4)
- **หน้าเพจ:** `pages/finance/{money-transfer,bill-payment}-service/index.vue` เรียงส่วนตามสถานะใหม่ Owner เห็นส่วนของ Manager ตามสิทธิ์ `FINANCE_ROLES.manager` (แก้ BUG-059 โดยดูทุก role ไม่ใช่แค่ primary role)
- **History และ Inbox** (`utils/finance-history.ts`): แยก "งานค้างของ role" (`recording` → Manager, `closed*` → Auditor, `audited*` → Owner) ออกจาก "ป้ายข้อสังเกต" (มีส่วนต่าง, 🟡, ไม่ทราบสาเหตุ, 💬 Owner) เรียงจากวันล่าสุดลงไป Daily Sales ใช้กฎเดิม

---

## 7. แผน PR (ทุกข้อทำทั้ง MT และ BP)

| PR | ขอบเขต | ตรวจรับ (นอกจาก `npm test`, `npm run lint`, `type-check`, `build`) |
|---|---|---|
| **R1: ไทม์ไลน์ + เวลาเงินเคลื่อน** | events (JSON + Firestore + contract test + seed/`deleteTestData`), `requestId`, `occurredAt` / `enteredAt` + เรียงแบบเดียว, `editCount`, บังคับเหตุผลเมื่อแก้รายการที่สำเร็จแล้ว, ลบได้เฉพาะ draft (BUG-062), `DayTimeline` + `EditedBadge` บน workflow เดิม, **เพิ่ม `npm test` ใน PR Check** | workflow เดิมทำจนอนุมัติได้; แก้รายการแล้วเห็นค่าก่อนและหลัง; ลบ draft แล้วเหตุการณ์ยังอยู่; ส่งคำขอเดิมซ้ำไม่เกิดเหตุการณ์ซ้ำ; BP ลบรายการที่สำเร็จแล้วไม่ได้ (422); ตรวจเส้นทางเปลี่ยนสถานะที่พารายการกลับเป็น draft |
| **R2a: สูตรยอดสำหรับปิดวัน** | `FinanceServiceAdapter.expected` ของ MT และ BP, BP `cashCollected` (BUG-060), ช่องจำนวนเงินรับทศนิยม (BP), หน้าตรวจนับเดิมใช้สูตรใหม่ | Step 1/2 เดิมยังผ่านทั้งคู่; บิล 123.45 ค่าบริการ 5 ให้ผล ธนาคาร −123.45, เงินสดรับบิล +124, ค่าบริการ +5, ส่วนต่าง 0 |
| **R2b: Finance Day ครบวงจร** | `types/finance-day.ts`, `finance-day-flows.ts`, สถานะใหม่ทุกที่ (49 ไฟล์), routes ข้อ 5.2, กฎยอดเริ่มต้นและวันค้าง (5.3), `version` / `requestId` (5.4), `auditOutcome` (5.5), `CloseDayPanel` / `DifferenceList` / `AuditPanel` / `OwnerApprovalPanel` ขั้นใช้งานได้, ลบ `needs_correction`, ลบข้อมูลทดสอบ MT/BP เก่าและ seed ชุดใหม่, BUG-059, guard tests ใหม่ | อย่างน้อย 4 เส้นทางต่อบริการ: (1) วันศูนย์รายการ ยอดตรง จนอนุมัติ (2) วันมีส่วนต่าง มีสาเหตุ จนอนุมัติพร้อมหมายเหตุ (3) เปิด N ก่อนปิด P แล้ว N ตรวจไปก่อน (4) Auditor เปิดหน้าค้างขณะ Manager แก้สาเหตุ ได้ 409; ค่าธรรมเนียมกลางคืน 1,000 → 990 ได้ส่วนต่างต้นวัน −10 และตอนปิด 0; ยอดจริง 0 ≠ ไม่กรอก |
| **R3: หน้าตรวจ ประวัติ Inbox ฉบับเต็ม** | หน้าจอ 3 ตัวเลขฉบับเต็ม, รายละเอียดสาเหตุ, ป้าย "ไม่ทราบสาเหตุ", หมายเหตุ Owner ทุก role เห็น, History และ Inbox แยกงานกับข้อสังเกต | ทั้ง 4 role เห็นข้อมูลตามสิทธิ์; ป้ายข้อสังเกตไม่เพิ่มจำนวนงานค้าง; วันที่ตรวจแล้วเปิดดูเหตุผลเดิมได้; Daily Sales ทำงานเหมือนเดิม |
| **R4: รายการธนาคาร + ย้อนหลัง** | `bank_fee` / `bank_interest` / `bank_other` ในเมนู "⋯", ผลต่อยอดมีเทสต์ครบ, ประเภทที่ไม่รู้จักได้ 400, ป้าย "บันทึกย้อนหลัง" + `occurredAt` กรอกเอง + เตือนแทนบล็อก, เตือนเมื่อค่าธรรมเนียมอาจซ้ำกับส่วนต่างต้นวัน | เงินสดไม่เปลี่ยนจากรายการธนาคาร; แทรกรายการย้อนหลังแล้วยอดก่อนและหลังเรียงใหม่ถูกต้องและยังเห็นเวลาที่คีย์ |

- **ลำดับ:** R1 → R2a → R2b → R3 / R4 (คู่ขนานได้) ก่อน merge ตัวที่สองของ R3 / R4 ให้ทดสอบข้ามงานหนึ่งรอบ: ค่าธรรมเนียมย้อนหลัง → ปิดวัน → Auditor เทียบ Statement → Owner อนุมัติ
- **ทุก PR:** เพิ่มแถว manual test ใน `TESTING_PLAN.md` และใช้ contract test บน emulator (`npm run test:emulator`) เมื่อแตะ repository, seed หรือสูตรยอด
- **เอกสารที่ต้องอัปเดตตาม PR:** `WORKFLOWS.md` (FLOW 2, 3), `API_ENDPOINTS.md`, `STATE_MANAGEMENT_ARCHITECTURE.md`, `server/repositories/README.md`, `FIREBASE.md` (collections ใหม่), `CI_CD.md` (R1), `CLAUDE.md` (ส่วน Finance services) และเมื่อเสร็จทั้งหมด ย้ายเอกสารชุดนี้ไป `docs/ARCHIVE/`

---

## 8. ความเสี่ยงและวิธีรับมือ (จาก Codex เรียงตามความรุนแรง)
| ความเสี่ยง | รับมือ |
|---|---|
| ปิดวันข้ามวันและการรับรองข้อมูลคนละฉบับ | 5.3 ทำใน unit เดียว + `version` (5.4) + เทสต์ทั้งสองลำดับและคำขอพร้อมกัน |
| `appendEvent` เขียนทับหรือเกิดซ้ำ | `tx.create()` + `requestId` + เทสต์ retry ภายในคำขอ แยกจากเทสต์คำขอซ้ำ |
| JSON เขียนหลายไฟล์ | events อยู่ใน snapshot และ rollback + ระบุข้อจำกัดใน README |
| สิทธิ์อ่านไทม์ไลน์และ guard test | อ่านผ่าน API เท่านั้น ปรับ `financeRoutesRequireAuth.spec.ts` ให้ตรงโครงสร้างใหม่ และคงเทสต์พฤติกรรม 403 / 409 / ไม่มีการเขียน |
| Seed และ cleanup ทิ้งประวัติค้าง | events อยู่ใน seed และ `deleteTestData` เทสต์ seed → ไทม์ไลน์ → ล้าง → seed config |
| Store `@ts-nocheck` อ่านฟิลด์เก่า | `npm test` ใน CI (R1), ค้นชื่อฟิลด์เก่าให้หมดใน R2b, ส่วนที่เขียนใหม่ใน composable มี type ครบ |

---

## 9. ปล่อยให้ผู้สร้างตัดสินใจ
- ตำแหน่งและชื่อ component และ composable, การจัดวางหน้าจอ และข้อความภาษาไทย (ตามแนว design system เดิม)
- รูปแบบ `requestId` และ id ของ cause / difference
- วิธีแบ่ง commit ภายในแต่ละ PR และวิธีเขียนสคริปต์ seed ชุดใหม่ (ต้องไม่แต่งข้อมูลที่ดูเหมือนข้อมูลจริง ข้อ 3.10)
- ถ้าระหว่างทำพบว่า R2b ใหญ่เกินจะรีวิวได้ ให้เสนอการแบ่งเพิ่ม โดยรักษาเงื่อนไข "แอปใช้งานได้ครบหลังทุก PR"
