# ทางเลือกวิธีสร้าง: Finance Workflow Redesign (MT + BP)

> **สถานะ:** ✅ เลือกแล้ว (11 ธ.ค. 2569): ข้อ 1–4 ตาม ⭐ และข้อ 5 ปรับเป็น 5 PR (R1 → R2a → R2b → R3/R4) ตามคำแนะนำของ Codex ผลอยู่ใน [`FINANCE_WORKFLOW_REDESIGN_DESIGN.md`](FINANCE_WORKFLOW_REDESIGN_DESIGN.md) ไฟล์นี้เก็บไว้เป็นบันทึกทางเลือกที่พิจารณา
> **ความต้องการ (ตกลงแล้ว):** [`docs/REQUIREMENTS/FINANCE_WORKFLOW_REDESIGN.md`](../REQUIREMENTS/FINANCE_WORKFLOW_REDESIGN.md) อ่านไฟล์นั้นก่อน ข้อ 3.1–3.12 คือสิ่งที่ต้องสร้าง
> **ข้อจำกัด:** ทำก่อน launch plan PR 6 · MT และ BP ต้องเปลี่ยนเหมือนกันใน PR เดียวกัน · ข้อมูลทดสอบเก่าใน `public/data` (MT + BP) ลบได้ · production ยังไม่มีข้อมูลจริง · ทุก PR ต้องผ่าน manual test ก่อนขึ้น `main` · CI รัน `npm run lint` แต่ไม่รัน `npm test`

---

## ข้อเท็จจริงจากโค้ดที่ใช้ประกอบการตัดสินใจ

- **Repository สองชุดต่อบริการ** (JSON + Firestore) ใช้ interface เดียวกัน กฎธุรกิจอยู่ใน `*-flows.ts` ที่ใช้ร่วมกันทั้งสองชุด และมี contract test (`tests/unit/server/*.contract.spec.ts`) รันกับทั้งสองชุด (`server/repositories/README.md`)
- **เขียนผ่าน `runInTransaction` เสมอ** บน JSON จะทำทีละ unit (queue) บน Firestore เป็น transaction เดียวที่ retry ได้ (`firestore-unit-of-work.ts`) และ callback ต้องไม่มี side effect
- **Firestore:** แต่ละ record เป็น document หนึ่งชิ้น (`mtTransactions/{id}`, `mtSummaries/{date}`, `mtBalances/{date}` และ `bp*` แบบเดียวกัน) query แค่ `where date == X` แล้วเรียงในหน่วยความจำ จึงไม่มี composite index ไม่มี `firestore.indexes.json` และอัปเดตแบบแทนที่ทั้ง document
- **Summary ของ MT กับ BP มีรูปแบบต่างกัน:** MT ใช้ `step1.*`, `step2.*` แบบ nested ส่วน BP ใช้ `step1CompletedAt`, `step2Actual…` แบบ flat และ method ของ store ก็ชื่อต่างกัน (เช่น MT `deleteTransaction` เทียบกับ BP `deleteDraftTransaction`)
- **ยอดของ BP** ถูกคำนวณใหม่และบันทึกใน `bpBalances/{date}` ทุกครั้งที่เขียน (`recalculatedBalance`) ส่วนยอดก่อนและหลังของ MT คำนวณสดฝั่ง client (`computeBalanceImpacts`) แต่ route ฝั่ง server ยังคำนวณซ้ำแยกไว้
- **ชื่อสถานะเดิม**ถูกอ้างถึงใน 49 ไฟล์ (รวมเทสต์ 23 ไฟล์)
- **Shared components ที่มีอยู่:** `WorkflowProgressBar`, `OwnerDecisionCard`, `CashVerificationTable`, `WorkflowStepSummaryCard`, `BalanceSnapshot` และอื่น ๆ ใน `components/shared/`

---

## การตัดสินใจ 1: เก็บไทม์ไลน์และประวัติการแก้ไขที่ไหน (ข้อ 3.9)

| | ก. Collection แยกแบบเขียนต่อท้ายอย่างเดียว ⭐ | ข. Array `events[]` ใน summary ของวัน | ค. `history[]` ในแต่ละ record |
|---|---|---|---|
| รูปแบบ | `mtEvents/{id}`, `bpEvents/{id}` (JSON: `*-events.json`) ฟิลด์ `{ date, at, actorUid, actorName, type, entity: { kind, id }, before, after, reason }` | ต่อท้าย `summary.events` | รายการและ summary เก็บประวัติของตัวเอง แล้วไทม์ไลน์รวมจากทุกที่ |
| ข้อดี | แก้หรือลบไม่ได้โดยออกแบบ (repo มีแค่ `appendEvent`), query ด้วย `date ==` แบบเดียวกับที่ใช้อยู่ ไม่ต้องมี index, draft ที่ถูกลบยังมีร่องรอย, ขยายไปใช้กับ Daily Sales ได้ | อ่านครั้งเดียวได้ทั้งวัน ไม่ต้องมี collection ใหม่ | อยู่ติดกับข้อมูลที่เปลี่ยน |
| ข้อเสีย | เพิ่ม collection และไฟล์ JSON ต่อบริการ, ต้องเพิ่ม `appendEvent` ใน interface ทั้งสองชุดพร้อม contract test | **ทุกการแก้รายการต้องเขียน summary ด้วย** ทำให้ Firestore transaction ชนกันบ่อยเมื่อพนักงานหลายคนทำพร้อมกัน และเพราะอัปเดตแบบแทนที่ทั้ง document ข้อผิดพลาดใน flow อาจลบ events ทิ้งได้ | ไทม์ไลน์ต้องรวมจากหลายแหล่ง, draft ที่ถูกลบเสียประวัติไปด้วย, ห้ามแก้ย้อนหลังได้ยาก |

**ข้อเสนอของ Claude: ก.** เหตุการณ์ถูกเขียนใน unit เดียวกับการเปลี่ยนแปลงข้อมูลเสมอ ป้าย "แก้ไขแล้ว" ใช้ฟิลด์ `editCount` หรือ `lastEditedAt` บนรายการ เพื่อไม่ต้อง query events ทุกแถว

---

## การตัดสินใจ 2: เก็บข้อมูลปิดวัน ส่วนต่าง สาเหตุ และความเห็นของ Auditor ที่ไหน (ข้อ 3.2, 3.6, 3.7)

| | ก. อยู่ใน summary ของวัน ⭐ | ข. Collection แยก (`mtDifferences/{id}`, `mtCauses/{id}`) |
|---|---|---|
| รูปแบบ | `summary.close = { closedAt, closedBy, bankActual, cashCounted{…}, expected{…} }`, `summary.differences[] = { id, kind: 'opening' \| 'bank' \| 'cash:<field>', expected, actual, diff, sourceDate? }`, `summary.causes[] = { id, differenceIds[], category, txnId?, correctAmount?, text, by, at }`, `summary.audit.verdicts{ [differenceId]: { verdict, note } }` | แยก document ต่อรายการ |
| ข้อดี | ข้อมูลของวันมีขนาดเล็ก (ไม่กี่ส่วนต่างต่อวัน) อ่านพร้อม summary ได้เลย ล็อกและเปลี่ยนสถานะใน unit เดียว และมีการเปลี่ยนแปลงน้อยครั้งต่อวัน จึงไม่ชนกัน | แยกสิทธิ์และเขียนแยกกันได้ |
| ข้อเสีย | ต้องระวังการแทนที่ทั้ง document (ใช้ flow ร่วมกันและเทสต์ครอบ) | ต้อง query หลายที่ และความสอดคล้องระหว่าง collection ยากกว่า |

**ข้อเสนอของ Claude: ก.** ส่วนต่างต้นวันที่ต้องนับเป็นของ "วันที่ปิดทีหลัง" (ข้อ 3.12) เก็บ `sourceDate` ไว้อ้างอิงวันคู่กัน

---

## การตัดสินใจ 3: MT กับ BP ใช้โค้ดร่วมกันแค่ไหน

| | ก. แก้คู่ขนานแยกกันเหมือนเดิม | ข. "Finance Day" ร่วมกัน ⭐ | ค. รวม MT กับ BP เป็นบริการเดียว |
|---|---|---|---|
| ส่วนที่ร่วมกัน | ไม่มี (มีแค่ shared components บางตัว) | **รูปแบบ summary ของวันแบบเดียว** (`types/finance-day.ts`: สถานะ, close, differences, causes, audit, approval), **flow ฝั่ง server ร่วมกัน** (`server/repositories/finance-day-flows.ts`: open, close, cause, audit, approve, events), **guard ร่วมกัน**, **components ร่วมกัน** (หน้าปิดวัน, ตารางส่วนต่าง, ไทม์ไลน์, ส่วนของ Auditor และ Owner) | ทั้งหมด |
| ส่วนที่แยกตามบริการ | ทั้งหมด | ประเภทรายการ, ฟอร์มรายการ, ผลต่อยอด (`transactionEffect` ของ MT มี 4 บัญชี, ของ BP มี 3 บัญชีรวมยอดบิลกับเงินสดที่เก็บแยกกัน), ช่องเงินสดที่ต้องนับ, รายการโปรด, ค่าบริการ | — |
| ข้อดี | Diff เล็กต่อไฟล์ เสี่ยงน้อยในระยะสั้น | ตรงกับกฎ "MT และ BP ต้องเหมือนกัน" โดยโครงสร้าง แก้ที่เดียวได้ทั้งคู่ และ**จังหวะดีเพราะ summary กับ workflow ต้องเขียนใหม่อยู่แล้ว และข้อมูลเก่าลบได้** | ไม่มีโค้ดซ้ำ |
| ข้อเสีย | ทุกอย่างทำสองรอบ ฟีเจอร์ใหม่จำนวนมาก (ส่วนต่าง สาเหตุ ไทม์ไลน์) จะเริ่มต่างกันอีก | ต้องออกแบบ interface ระหว่างส่วนร่วมกับส่วนเฉพาะให้ดี, เปลี่ยน store, route และเทสต์จำนวนมาก | ใหญ่เกินไป บริการต่างกันจริงในรายการและยอด และเสี่ยงต่อกำหนดการ go-live |

**ข้อเสนอของ Claude: ข.** Route ยังแยกตามบริการ (`/api/money-transfer/...`, `/api/bill-payment/...`) แต่เรียก flow ร่วมกัน store สองตัวอาจใช้ composable ร่วมสำหรับส่วนของวัน

---

## การตัดสินใจ 4: เปลี่ยนชื่อสถานะ (ข้อ 3.10)

| | ก. เปลี่ยนทีเดียวใน PR เดียว ⭐ | ข. ใช้ทั้งชื่อเก่าและใหม่ระหว่างเปลี่ยน |
|---|---|---|
| | ข้อมูลเก่าถูกลบอยู่แล้ว จึงไม่ต้องรองรับสองแบบ | ต้องมี mapping และเทสต์ทั้งสองแบบ ซึ่งไม่มีประโยชน์เพราะไม่มีข้อมูลจริง |

---

## การตัดสินใจ 5: แบ่ง PR

ทุก PR ทำทั้ง MT และ BP และแต่ละ PR ต้อง**ทำให้แอปใช้งานได้ครบทั้ง workflow** เพื่อให้ manual test ได้

### ข้อเสนอ ⭐ (4 PR)
| PR | เนื้อหา | หมายเหตุ |
|---|---|---|
| **R1: ฐานข้อมูลใหม่ + ไทม์ไลน์** | Collection events (ก.) + `appendEvent` (JSON/Firestore + contract test), ทุก write route เขียน event, ป้าย "แก้ไขแล้ว" + หน้าไทม์ไลน์, `occurredAt` (MT + BP เรียงแบบเดียวกัน), ลบได้เฉพาะ draft (BUG-062), บังคับเหตุผลเมื่อแก้รายการที่สำเร็จแล้ว | ยังใช้ workflow เดิม ความเสี่ยงต่ำ ทำได้ทันที |
| **R2: ปิดวัน + สถานะใหม่ + Finance Day** | `types/finance-day.ts` + `finance-day-flows.ts`, สถานะใหม่แทนทั้งหมด, route `close` แทน `complete-step1/2`, ยอดธนาคารจริง, กฎยอดเริ่มต้น (ข้อ 3.3, 3.12), ส่วนต่างและสาเหตุ, ลบ `needs_correction` และปุ่มส่งคืนของ Auditor และ Owner (ให้ทั้งสองยังกดยืนยันได้แบบเดิม), ลบข้อมูลทดสอบเก่าและ seed ชุดใหม่, BUG-059 | **PR ใหญ่ที่สุด** แตะ 49 ไฟล์ที่อ้างถึงสถานะ |
| **R3: Auditor + Owner แบบใหม่** | เทียบ 3 ตัวเลข (Statement ก่อนเวลาปิด), ความเห็นต่อส่วนต่าง (สองชั้น), กฎปุ่ม, ป้าย "ไม่ทราบสาเหตุ", Owner 2 ตัวเลือก + หมายเหตุที่ทุก role เห็น, History และ Inbox แยกงานกับข้อสังเกต | |
| **R4: รายการธนาคาร + ย้อนหลัง + ทศนิยม BP** | 3 ประเภทใหม่ (เมนู "⋯"), ผลต่อยอดของทุกประเภทมีเทสต์ครบ, ป้าย "บันทึกย้อนหลัง" + เตือนแทนบล็อก, BP ยอดบิลกับเงินสดที่เก็บ (BUG-060) | ทำคู่ขนานกับ R3 ได้ |

### ทางเลือกอื่นที่พิจารณา
- **2 PR ใหญ่** (ฝั่งข้อมูลและฝั่งหน้าจอ): manual test ยาก และหน้าจอเสียระหว่างสอง PR ไม่ผ่านเงื่อนไข "แอปใช้งานได้ทุก PR"
- **แยกตามบริการ** (MT ก่อน แล้ว BP): ผิดกฎ "MT และ BP ใน PR เดียวกัน"

---

## คำขอสำหรับผู้ตรวจ (Codex)
1. ให้ความเห็นและคำแนะนำในแต่ละการตัดสินใจ (1–5): เห็นด้วยกับข้อเสนอไหม มีทางเลือกที่ดีกว่าไหม และข้อเสียที่ยังไม่ได้เขียน
2. ตรวจว่าข้อเสนอ**ครอบคลุมความต้องการ 3.1–3.12 ทั้งหมด**ไหม มีข้อไหนไม่มี PR รองรับ
3. ความเสี่ยงทางเทคนิคเฉพาะของ repo นี้ เช่น Firestore transaction retry กับ `appendEvent`, การแทนที่ทั้ง document, queue ของ JSON, `// @ts-nocheck` ใน store, เทสต์ guard ที่ต้องแก้ (`financeRoutesRequireAuth.spec.ts`, `financeGuards.spec.ts`), seed script และ `firestore.rules`
4. ขนาดของ R2 ใหญ่เกินไปไหม ควรแบ่งอย่างไรโดยไม่ทำให้แอปเสียระหว่าง PR
5. ลำดับ PR และสิ่งที่ทำคู่ขนานได้

ขอผลเป็น: การตัดสินใจ / เห็นด้วยหรือไม่ / เหตุผล / ข้อเสนอ และสรุปความเสี่ยงเรียงตามความรุนแรง
