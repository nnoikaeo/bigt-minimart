# แผนการทดสอบ Service Harmonization (Phase 1-6)

> **วันที่จัดทำ:** 14 เมษายน 2569  
> **อ้างอิง:** `docs/ARCHIVE/PROGRESS/SERVICE_HARMONIZATION_PLAN.md` (archived — implementation complete)  
> **อัปเดตล่าสุด:** 5 พ.ย. 2569  
> **สถานะ implement:** Phase 1-6 เสร็จสมบูรณ์ (27 Tasks, PRs #127-#140)  
> **เป้าหมาย:** ทดสอบทุก feature ที่ implement เพื่อยืนยันว่าทำงานถูกต้องก่อน deploy

---

## สารบัญ

1. [ภาพรวมแผนการทดสอบ](#1-ภาพรวมแผนการทดสอบ)
2. [ขั้นตอนที่ 1: Manual Test (คนทดสอบ)](#2-ขั้นตอนที่-1-manual-test)
3. [ขั้นตอนที่ 2: Bug Fix (AI แก้ไข)](#3-ขั้นตอนที่-2-bug-fix)
4. [ขั้นตอนที่ 3: E2E Playwright (AI เขียน + รัน)](#4-ขั้นตอนที่-3-e2e-playwright)
5. [Task Breakdown](#5-task-breakdown)
6. [บันทึกผลการทดสอบ](#6-บันทึกผลการทดสอบ)

---

## 1. ภาพรวมแผนการทดสอบ

### ลำดับการทดสอบ (3 ขั้นตอน)

```
ขั้นตอน 1: Manual Test (คนทดสอบ)          ← คุณทดสอบเอง ตาม checklist
    │   ใช้ Skill: ไม่ใช้ (AI สร้าง checklist ให้)
    │   1 Task = 1 Chat
    ▼
ขั้นตอน 2: Bug Fix (AI แก้ไข)              ← AI แก้ bug ที่พบจาก Manual Test
    │   ใช้ Skill: refactor / review-and-refactor
    │   1 Task = 1 Chat
    ▼
ขั้นตอน 3: E2E Playwright (AI เขียน + รัน) ← AI เขียน E2E tests ป้องกัน regression
        ใช้ Skill: webapp-testing
        1 Task = 1 Chat
```

### Skill ที่ใช้ในแต่ละขั้นตอน

| ขั้นตอน | Skill | เหตุผล |
|---|---|---|
| **Manual Test** | ไม่ใช้ skill | คนทดสอบผ่าน browser ตรวจ UI/UX/data ด้วยตา |
| **Bug Fix** | `refactor` | แก้ไข code structure โดยไม่เปลี่ยน behavior |
| **Bug Fix** | `review-and-refactor` | review + แก้ตาม coding guidelines |
| **Bug Fix** | `unit-test-vue-pinia` | เขียน unit test ป้องกัน regression (ถ้าจำเป็น) |
| **E2E Playwright** | `webapp-testing` | เขียน Playwright automation tests |

### สิ่งที่ต้องเตรียมก่อนเริ่ม

1. **เปิด dev server:** `npm run dev` (http://localhost:3000)
2. **มี account 3 roles:** Manager, Auditor, Owner
3. **มี test data:** ดูตาราง "Test Data Reference" ท้ายเอกสาร
4. **เปิด browser:** Chrome หรือ Edge (DevTools F12 ไว้ดู console errors)

---

## 2. ขั้นตอนที่ 1: Manual Test

> **ทดสอบโดย:** คุณ (เจ้าของโปรเจค)  
> **วิธี:** เปิด browser → login → ทำตาม checklist ทีละข้อ  
> **บันทึกผล:** ✅ ผ่าน / ❌ ไม่ผ่าน (อธิบายปัญหา) / ⚠️ มีปัญหาเล็กน้อย

### กฎการทดสอบ

- ทดสอบทีละ Task (1 Task = 1 หัวข้อ)
- ถ้าพบ bug ให้ **จดไว้ก่อน** แล้วทดสอบต่อ (ไม่ต้องหยุด)
- หลังทดสอบครบ → รวบรวม bug list → ส่งให้ AI แก้ (ขั้นตอน 2)
- ทดสอบทั้ง **Money Transfer (MT)** และ **Bill Payment (BP)** เปรียบเทียบกัน

---

### MT-1: Manual Test — Money Transfer History Page

> **หน้าที่ทดสอบ:** `/finance/money-transfer-history`  
> **Login ด้วย:** ทดสอบ 3 role (Manager → Auditor → Owner)

#### ขั้นตอนการทดสอบ

**Step 1: เปิดหน้า History (login เป็น Manager)**
1. เปิด browser → ไปที่ http://localhost:3000/login
2. Login ด้วย account Manager
3. ไปที่เมนู "บริการโอนเงิน" ในแถบด้านข้าง
4. ตรวจสอบว่าเห็นหน้า History (รายการประวัติ)

**Step 2: ตรวจสอบ Pending Inbox**
- [x] เห็น Pending Inbox cards (Manager / Auditor / Owner)
- [x] ตัวเลข count ในแต่ละ card ถูกต้อง
- [x] กดที่ card → filter รายการตาม role

**Step 3: ตรวจสอบตารางรายการ**
- [x] ตาราง แสดง columns: วันที่, สถานะ, จำนวนรายการ, ยอดรวม, ปุ่ม Action
- [x] Status Badge แสดงสีถูกต้อง (เขียว=approved, เหลือง=in_progress, แดง=needs_correction)
- [x] Status ใหม่แสดงถูกต้อง: `step2_completed_with_notes`, `audited_with_issues`, `approved_with_notes`

**Step 4: ทดสอบเพิ่มรายการใหม่**
- [x] กดปุ่ม "+ บันทึกรายการใหม่"
- [x] เลือกวันที่ → กด Submit
- [x] ⚠️ **Backdated Warning:** เลือกวันที่ที่ไม่ใช่วันนี้ → ต้องเห็น alert สีเหลือง "คุณกำลังเลือกวันที่ย้อนหลัง" (ข้อความเดียวกับ BP ตั้งแต่ PR #166)
- [x] หลัง submit → navigate ไปหน้า Service

**Step 5: ตรวจสอบปุ่ม Action**
- [x] กดปุ่ม Action ในแต่ละแถว → navigate ไปหน้า Service พร้อม date ถูกต้อง

**Step 6: ทดสอบด้วย Auditor (logout → login Auditor)**
- [x] เห็น Pending Inbox → Auditor card แสดง count ถูกต้อง
- [x] Inbox count นับ: step2_completed + step2_completed_with_notes (needs_correction อยู่การ์ด Manager ตั้งแต่ BUG-043, PR #166 — ✅ ทดสอบผ่าน 14 พ.ย. 2569: การ์ด Auditor 4)
- [x] กด Action → ไปหน้า Service ในมุมมอง Auditor

**Step 7: ทดสอบด้วย Owner (logout → login Owner)**
- [x] เห็น Pending Inbox → Owner card แสดง count ถูกต้อง
- [x] Inbox count นับ: audited + audited_with_issues
- [x] กด Action → ไปหน้า Service ในมุมมอง Owner

---

### MT-2: Manual Test — Money Transfer Service Page (Manager Flow)

> **หน้าที่ทดสอบ:** `/finance/money-transfer-service?date=YYYY-MM-DD`  
> **Login ด้วย:** Manager  
> **เป้าหมาย:** ทดสอบ Step 1 (บันทึกรายการ) + Step 2 (ตรวจนับเงิน)

#### ขั้นตอนการทดสอบ

**Step 1: เปิดหน้า Service วันใหม่ (ยังไม่มีข้อมูล)**
1. ไปที่ History → เพิ่มรายการวันใหม่ (หรือเลือกวันที่ status = `step1_in_progress`)
2. ตรวจสอบหน้า Service ที่เปิดขึ้น

- [x] **Workflow Progress Bar:** เห็น 4 ขั้นตอน (บันทึก → ตรวจนับ → Auditor → Owner)
- [x] ขั้นตอน "บันทึก" highlight สี amber (กำลังทำ)
- [x] **Opening Balance Alert:** เห็นข้อความเตือน "ต้องตั้งยอดเริ่มต้นก่อน"

**Step 2: ตั้ง Opening Balance**
- [x] กดปุ่ม "ตั้งยอดเริ่มต้น" → เปิด modal
- [x] เห็นตัวเลือก "ยกยอดจากวันก่อน" / "กำหนดเอง"
- [x] เลือก "กำหนดเอง" → ใส่ตัวเลข → กด Submit
- [x] หลัง submit → Opening Balance alert หายไป
- [x] **Balance Cards** แสดงยอดเริ่มต้นถูกต้อง

**Step 3: ตรวจสอบ Balance Cards**
- [x] **CompactBalanceSummary:** เห็น cards แถวบน (4 cards)
- [x] กดปุ่ม "▼ ขยาย" → เห็น cards แถวล่าง (4 cards เพิ่มเติม)
- [x] กดปุ่ม "▲ ย่อ" → cards แถวล่างหายไป
- [x] ตัวเลขเริ่มต้นถูกต้อง (เงินเริ่มต้น = Opening Balance ที่ตั้งไว้)

**Step 4: ตรวจสอบ Quick Actions**
- [x] เห็นปุ่ม Quick Actions (โปรด / โอน / ถอน / ฝาก)
- [x] กดปุ่ม "โอน" → เปิด Transaction Form → type = transfer
- [x] กดปุ่ม "ถอน" → เปิด Transaction Form → type = withdrawal
- [x] กดปุ่ม "ฝาก" → เปิด Transaction Form → type = owner_deposit

**Step 5: บันทึก Transaction**
- [x] กรอกข้อมูลใน Transaction Form → กด Submit
- [x] ตารางรายการ เพิ่มแถวใหม่
- [x] **Commission Auto-calculate:** เปลี่ยนจำนวนเงิน → ค่าบริการคำนวณอัตโนมัติ
- [x] กดปุ่ม Manual → สามารถแก้ค่าบริการเองได้
- [x] Balance Cards อัปเดตตัวเลข

**Step 6: ทดสอบคิว Draft (รอดำเนินการ)**
> ⚠️ เปลี่ยนเป็น **คิว draft** แล้ว (PR คิว draft, ต.ค. 2569 — สเปก `docs/REQUIREMENTS/DRAFT_QUEUE_AND_CASH_LOAN.md`):
> รายการโอน/ถอนใหม่เข้าคิว "รอดำเนินการ" เสมอ (ไม่ต้องเลือก "สำเร็จ/ไม่สำเร็จ" แล้ว) — ฝากเงินบันทึกเป็นสำเร็จทันที
> (ผลทดสอบแบบเดิม 15-27 เม.ย. 2569 ผ่าน แต่พฤติกรรมเปลี่ยนแล้ว → ทดสอบใหม่ตามรายการด้านล่าง)
> ผลรอบ 1 (17 ต.ค. 2569): ฟอร์ม + บันทึกเข้าคิวผ่าน — กด "ดำเนินการ" ตอนยอดไม่พอแล้วไม่เห็นข้อความแจ้ง (BUG-007) + modal รายละเอียดมีปุ่มมากเกิน (BUG-008) → แก้แล้ว; รอบ 2: dialog "ดำเนินการไม่ได้" ✅, คลิกแถวไม่เปิด modal (BUG-009) → แก้แล้ว; รอบ 3: ฝาก 10,000 → ดำเนินการ 5,000/300/200 (รายการโปรด), ยกเลิก 500 — ยอดถูกต้องทุกขั้น (บัญชี 8,250 / เงินสด 6,750), checklist Step 1 ครบ ✅; รอบ 4: แก้ไข draft 100 → 150 ยังอยู่ในคิว ✅, modal แบบใหม่ ✅ → **Step 6 ผ่านครบ 14/14**
- [x] ฟอร์มรายการใหม่ (โอน/ถอน) ไม่มีตัวเลือก "สำเร็จ / ไม่สำเร็จ" — มีข้อความว่าจะเข้าคิว + ปุ่ม "บันทึกเข้าคิว"
- [x] แถบยอดเงินในฟอร์มเป็นข้อมูล (ยอดปัจจุบัน → หลังดำเนินการ) — ยอดไม่พอแสดงสีเหลือง แต่ยังบันทึกได้
- [x] บันทึกโอนเงิน (ยอดพอ) → เข้าคิว "รอดำเนินการ" (ยอดใน Balance Cards ยังไม่เปลี่ยน)
- [x] บันทึกหลายรายการติดกัน → คิวแสดงครบทุกรายการ (ไม่บล็อกการบันทึก)
- [x] รายการโปรด → "บันทึกเข้าคิว" → เข้าคิวเหมือนฟอร์มปกติ (ยอดพอหรือไม่พอก็ตาม)
- [x] ฝากเงิน → บันทึกเป็น "สำเร็จ" ทันที (ไม่เข้าคิว) และยอดในบัญชีเพิ่ม
- [x] กด "ดำเนินการ" โอนเงินที่ยอดพอ → สำเร็จ + ยอดอัปเดต
- [x] กด "ดำเนินการ" โอนเงินที่ยอดในบัญชีไม่พอ → dialog "ดำเนินการไม่ได้": "ยอดในบัญชีไม่พอ (ขาด X)" — รายการยังอยู่ในคิว (ทั้งจากการ์ดคิวและจาก modal รายละเอียด)
- [x] ฝากเงินเข้า → กด "ดำเนินการ" รายการเดิมอีกครั้ง → สำเร็จ
- [x] กด "ดำเนินการ" ถอนเงินที่เงินสดไม่พอ → dialog "เงินสดไม่พอ (ขาด X)" (เช็คเงินสด ไม่ใช่ยอดในบัญชี — BUG-004)
- [x] กด "ยกเลิก" ที่รายการในคิว → ยืนยัน → สถานะ "ยกเลิก" ไม่กระทบยอด (เห็นใน tab "ทั้งหมด")
- [x] แก้ไขรายการในคิว (ปุ่มดินสอ) → บันทึกแล้วยังอยู่ในคิว (ไม่ auto-complete)
- [x] กดปุ่มลบ (ถังขยะ) ที่รายการในคิว → ลบออก
- [x] คลิกที่แถวรายการ (ตรงไหนก็ได้ รวมชื่อบัญชี/สถานะ) → เปิด Detail modal (BUG-009)
- [x] Detail modal ของรายการในคิว: มีแค่ปุ่ม ยกเลิก / ดำเนินการ (แก้ไข/ลบ อยู่ที่แถวในตาราง) + ปิดด้วย ✕ มุมขวาบน

**Step 7: ทดสอบ Status Change**
> ⚠️ หมายเหตุ: ปุ่ม ⋮ (Status Change Modal แยก) ถูกลบออกแล้ว (PR #149)
> การเปลี่ยนสถานะทำผ่านปุ่ม 🔄 (ArrowPath) ที่แถวรายการ completed/on_hold → modal "แก้ไขรายการและเปลี่ยนสถานะ" (ปุ่มดินสอแสดงเฉพาะ draft)
> ทางเปลี่ยนสถานะ: completed → on_hold → completed / cancelled (ยกเลิกได้จาก on_hold เท่านั้น)
> ช่อง "เหตุผล" **required** เมื่อเปลี่ยนสถานะ (ไม่ required เมื่อเลือก "แก้ไขรายการ") — แก้ไขข้อความ 16 ต.ค. 2569 ให้ตรงกับหน้าจอจริง
- [x] ที่แถว transaction → กดปุ่มดินสอ (แก้ไข) → เปลี่ยนสถานะในฟอร์ม
- [x] เปลี่ยน completed → on_hold → บันทึกสำเร็จ (ช่องเหตุผลแสดง แต่ไม่ required)
- [x] เปลี่ยน on_hold → completed → บันทึกสำเร็จ
- [x] เปลี่ยน → cancelled → บันทึกสำเร็จ (ช่องเหตุผลแสดง แต่ไม่ required)

**Step 8: ทดสอบ Filter Tabs + Pagination**
> Login ด้วย **Manager** (`lek@bigt.co.th`) — ส่วนบันทึกรายการแสดงตาม **primaryRole** เท่านั้น (Owner ที่มี role manager ด้วยจะเห็นแค่ "⏳ Manager กำลังบันทึกรายการ")
> เพิ่ม tab "ยกเลิก" แล้ว (17 ต.ค. 2569, BUG-010) — ผลรวม 4 tab (สำเร็จ + รอดำเนินการ + พักรายการ + ยกเลิก) ต้องเท่ากับ "ทั้งหมด"
- [x] เห็น tabs: ทั้งหมด / สำเร็จ / รอดำเนินการ / พักรายการ (อยู่ใต้หัวข้อ "รายการธุรกรรมวันนี้")
- [x] เห็น tab "ยกเลิก" ต่อท้าย — badge ทั้ง 4 tab รวมกัน = "ทั้งหมด" และกด tab แล้วเห็นเฉพาะรายการที่ยกเลิก (BUG-010) — 17 ต.ค. 2569: 7 + 2 + 0 + 2 = 11 ✅
- [x] กดแต่ละ tab → filter รายการถูกต้อง (สำเร็จ 2, พักรายการ 1, รอดำเนินการ 0 → empty message "ไม่มีรายการที่มีสถานะ รอดำเนินการ")
- [x] badge count ในแต่ละ tab ตรงกับจำนวนจริง และอัปเดตทันทีเมื่อเปลี่ยนสถานะ (completed → on_hold → cancelled, สร้าง draft ผ่านรายการโปรด)
- [x] ถ้ามี > 10 รายการ → เห็น pagination `‹ 1 / 2 ›` (17 ต.ค. 2569 — 11 รายการ)
- [x] หน้า 2 เลขลำดับต่อเนื่อง (11, 12, …) และปุ่ม ‹ / › disabled ที่หน้าแรก/หน้าสุดท้าย (17 ต.ค. 2569)
- [x] เปลี่ยน tab ขณะอยู่หน้า 2 → กลับไปหน้า 1 (17 ต.ค. 2569)
- [x] อยู่หน้า 2 แล้วรายการลดเหลือ ≤ 10 (เช่น ลบ draft) → ตารางต้องไม่ว่าง (17 ต.ค. 2569: ลบ #11 ที่หน้า 2 → กลับหน้า 1 แสดง 10 รายการ — BUG-006 ไม่เกิดจริง)

**Step 9: ทดสอบ Favorites**
> แก้ข้อความ 17 ต.ค. 2569 ให้ตรงหน้าจอจริง: เลือกรายการโปรดแล้วไปหน้าใส่ยอดของ modal เอง (ไม่ได้เปิด Transaction Form) — จัดการผ่านปุ่ม ⚙️ "จัดการ"
- [x] กดปุ่ม "รายการโปรด" (Quick Actions) → เปิด Favorite Modal
- [x] เห็น 5 tabs (Tab #1-#5 พร้อมจำนวนบัญชีในแต่ละ tab)
- [x] ⚙️ จัดการ → "เพิ่มบัญชีโปรดใน Tab #N" → กรอกข้อมูล → บันทึก (เพิ่ม "เพ้นท์" ใน Tab #2)
- [x] เลือกบัญชีโปรด → ใส่จำนวนเงิน (ค่าบริการคำนวณอัตโนมัติ) → "บันทึกเข้าคิว" → เข้าคิวรอดำเนินการ (น้ำอ้อย 300 ฿)
- [x] แก้ไขบัญชีโปรดได้ (เปลี่ยนชื่อ + ธนาคาร KTB → BBL)
- [x] ลบบัญชีโปรด → มีแถบยืนยันในรายการ "ยืนยันลบ …?" → ลบแล้วจำนวนใน tab ลดลง

**Step 10: ทดสอบ Step 1 Completion Checklist**
- [x] เห็น Checklist 4 ข้อ ด้านล่าง:
  1. ✅ ตั้ง Opening Balance แล้ว
  2. ✅/❌ มีรายการอย่างน้อย 1 รายการ
  3. ✅/❌ ไม่มีรายการรอดำเนินการค้างอยู่ (คิว draft)
  4. ✅/❌ ไม่มีรายการ On Hold ค้าง
- [x] ปุ่ม "ยืนยันบันทึกรายการ" disabled เมื่อ checklist ไม่ครบ (ทดสอบทั้งกรณีมีคิว draft ค้าง และกรณีมีรายการพักค้าง — BUG-002 ผ่าน 3 พ.ย. 2569)
- [x] ปุ่ม enabled (สีเขียว) เมื่อ checklist ครบ
- [x] กดปุ่ม → สถานะเปลี่ยนเป็น step1_completed (17 ต.ค. 2569 — progress bar อยู่ที่ "ตรวจนับ", ยอด บัญชี 7,500 / เงินสด 7,500 / ค่าบริการ 110)

**Step 11: ทดสอบ Cash Verification (Step 2)**
> แก้ข้อความ 17 ต.ค. 2569 ให้ตรงหน้าจอจริง: แถว A (เงินสดโอน/ถอน) / B (ค่าบริการเงินสด) / C (ค่าบริการโอน — ดูอย่างเดียว) / รวม — แต่ละแถวแสดง "คาดหวัง" + ช่องนับจริง + ผลต่าง
> รอบ 1 (2026-03-11): ใส่ A 7,400 → ปุ่ม "ยืนยัน" disabled ค้าง + ไม่มีช่องหมายเหตุ (BUG-011) → แก้แล้ว; ใส่ตรง (A 7,500 / B 110) → ยืนยันได้ → `step2_completed` ✅
> กรณีมีผลต่าง ต้องทดสอบใหม่กับ **2026-03-08** (`step1_completed`) เพราะ 2026-03-11 ผ่าน Step 2 แล้ว
- [x] เห็นแถว A / B / C / รวม พร้อมยอดคาดหวัง
- [x] กรอกตัวเลขนับจริง → ส่วนต่างคำนวณอัตโนมัติ ("✓ ตรง" / -100 ฿)
- [x] มีผลต่าง → ช่อง "หมายเหตุ/สาเหตุ" (บังคับ) + "การดำเนินการต่อ" แสดงขึ้น; ปุ่ม "ยืนยัน" กดได้เมื่อกรอกหมายเหตุแล้วเท่านั้น (BUG-011)
- [x] ยอดตรง → ไม่มีช่องหมายเหตุ, ปุ่ม "ยืนยัน" กดได้ → `step2_completed` → กลับหน้าประวัติ (2026-03-11 = "รอตรวจสอบ")
- [x] มีผลต่าง → ยืนยัน → `step2_completed_with_notes` (2026-03-08: A 8,400 / คาดหวัง 8,500 → หน้าประวัติแสดง "รอตรวจสอบ (มีหมายเหตุ)")

---

### MT-3: Manual Test — Money Transfer Auditor Flow

> **เพิ่มเติมจาก BP-3 (31 ต.ค. 2569):** หน้าจอจริงของ MT ไม่แสดงตาราง Step 1 + Step 2 แยก — ตรวจว่าข้อ Step 1 ด้านล่างยังตรงหรือไม่; ลองซ้ำตรวจนับ Step 2 ของ MT (ช่องเริ่มว่าง, BUG-022); ตัดสินใจกติกาปุ่มเขียว MT ให้เหมือน BP หรือไม่ (BUG-026); เส้นขอบเข้มในช่องจำนวนเงิน/ค่าบริการของฟอร์ม MT

> **Login ด้วย:** Auditor  
> **เลือกวันที่:** status = step2_completed หรือ step2_completed_with_notes
>
> **แผนทดสอบหลังแก้ BUG-035 (PR #168):** รอบ A 2026-03-09 → `audited`; รอบ B 2026-03-08 (เงินขาด 100) → `audited_with_issues`; รอบ C 2026-03-10 → Auditor ส่งคืน → Manager แก้ → Auditor ตรวจซ้ำ → `audited` (ทั้ง 3 วันใช้ต่อใน MT-4) — รอบ C ทำหลัง PR #169 (กติกาปุ่มเขียวแบบ BP + Bank Statement บังคับ = ทดสอบ Step 3 ด้วย)
> - **รอบ A (14 พ.ย. 2569) ✅:** 09/03 Snapshot 6,260 → −2,900 → 3,360; ลอง Auditor นับ 2,850 / 60 → ส่วนต่าง −50 / +10 / รวม −40 คำนวณเอง; นับ 2,900 / 50 → ตรงกัน; ช่องรายละเอียดว่าง → "ส่งคืนแก้ไข" + "ยืนยันพร้อมหมายเหตุ" กดไม่ได้; "ยืนยันการตรวจสอบ" → ConfirmDialog → `audited`, Auditor เห็นกล่อง "รอ Owner อนุมัติ" + ผลตรวจแบบอ่านอย่างเดียว — ไม่ได้กรอก Bank Statement (ผลตรวจขึ้น "รายการเดินบัญชี: ไม่ได้ตรวจสอบ", ข้อมูล `bankStatementVerified: false`) แต่ปุ่มเขียวยังกดได้ → ตัดสินใจ BUG-026 ฝั่ง MT; console มี warning `loading` ของ ConfirmDialog (BUG-049); เปิด 09/03 ซ้ำหลัง audited: Progress bar อยู่ขั้น "อนุมัติ", badge "ตรวจสอบแล้ว", ยอดเงินตรงกับรายการ (โอน 4 รายการ 3,300 / ถอน 400 → บัญชี 6,260 − 3,300 + 400 = 3,360; เงินสด 3,300 − 400 + ค่าบริการ 50 = 2,950) ✅
> - **รอบ B (14 พ.ย. 2569) ✅:** 08/03 ยอดเริ่มต้น 14,760 (กำหนดเอง) → −8,500 → 6,260, เงินสด 8,590 ถูกตามรายการ; Manager นับ 8,400 / 90 (ขาด 100); ลอง Auditor นับ 8,300 / 80 → −200 / −10 / −210 แล้วนับ 8,500 / 90 → ตรงกัน; ไอคอนรูปตาเปิดรายละเอียด (ธนาคาร, บัญชี, ผลกระทบยอดเงิน, ปุ่ม ถูกต้อง / มีปัญหา); กด "มีปัญหา" แถว 1 → แถวแดง + "พบปัญหา", หัวแถบ "1 รายการมีปัญหา", ท้ายตาราง + กล่องเตือนด้านล่างขึ้นครบ; ใส่ "เงินสดขาด 100" → "ยืนยันพร้อมหมายเหตุ" → `audited_with_issues` (badge "ตรวจสอบแล้ว (มีปัญหา)", กล่อง "รอ Owner อนุมัติ") — ยังไม่ได้กรอก Bank Statement อีกรอบ; ปุ่มเขียวกดได้แม้มีรายละเอียดปัญหา + รายการมีปัญหา + Manager นับขาด → ผู้ทดสอบเห็นว่าควรกดได้เฉพาะ "ยืนยันพร้อมหมายเหตุ" (BUG-026 ฝั่ง MT); หน้าต่างยืนยันปุ่มขึ้น "ตกลง" + warning `confirm-label`, `loading` (BUG-049)
> - **รอบ C ส่วน Auditor ส่งคืน (14 พ.ย. 2569, หลัง PR #169) ✅:** 10/03 (10 รายการ, สำเร็จ 9, ค่าบริการ 110) ยอดเริ่มต้น 3,360 → +4,574 → 7,934; ยังไม่กรอก: ช่อง Auditor นับว่าง (placeholder 0, ผลต่าง "-"), 3 ปุ่มกดไม่ได้; Bank Statement 7,900 → −34 + นับ 5,436 / 100 ตรงกัน → ปุ่มเขียวกดไม่ได้ + ข้อความ "ใช้ปุ่ม ยืนยันพร้อมหมายเหตุ"; Bank Statement 7,934 → "ตรงกัน", ปุ่มเขียวกดได้, ข้อความหาย; พิมพ์ "นับเงินถอนใหม่" → ปุ่มเขียวกดไม่ได้, "ยืนยันพร้อมหมายเหตุ" + "ส่งคืนแก้ไข" กดได้; "ส่งคืนแก้ไข" → หน้าต่าง "ส่งคืนให้ Manager แก้ไข" (console ไม่มี warning แล้ว — BUG-049 ✅) → `needs_correction`: progress bar กลับขั้น "บันทึก", badge "ส่งกลับแก้ไข", กล่องเหลือง "ส่งคืนให้ Manager แก้ไขแล้ว — รอ Manager ตรวจนับเงินสดใหม่ / หมายเหตุ: นับเงินถอนใหม่", ฟอร์มตรวจสอบหาย; ข้อมูล: Step 1 คงอยู่, `step2` / `auditorVerification` ถูกล้าง, `needsCorrectionFrom: step2_completed` — เหลือ Manager แก้ + Auditor ตรวจซ้ำ
> - **รอบ C ส่วน Manager (14 พ.ย. 2569):** Progress bar ขั้น "บันทึก" + badge "ส่งกลับแก้ไข"; กล่องแดงกล่องเดียว "ส่งกลับให้แก้ไข — Auditor ส่งคืน / นับเงินถอนใหม่ / แก้รายการถ้าจำเป็น…" ไม่มี banner ซ้ำ ✅; การ์ดยอดเงินปัจจุบัน (ฝาก 10,000 / ถอน 90 / ค่าบริการ 100 + 10) + รายการด่วน + ปุ่มแก้ไข/เปลี่ยนสถานะในตารางกลับมาใช้ได้ ✅; เปิด "แก้ไขรายการและเปลี่ยนสถานะ" รายการโอน 1,000 เลือก "พักรายการ" แล้วกดปิดโดยไม่บันทึก — กล่องยอดขึ้น "8,934 → 7,934" (ผลของรายการเอง) ทั้งที่การพักจะทำให้ยอดเป็น 7,934 → 8,934 (BUG-050); "ยืนยันบันทึกรายการ" → `step1_completed`: progress bar ขั้น "ตรวจนับ", ฟอร์มตรวจนับมีกล่อง "ตรวจนับใหม่ — Auditor ส่งคืน / นับเงินถอนใหม่", ช่อง A / B เริ่มว่าง (BUG-022 ✅); นับ 5,436 / 100 → "ตรง" ทุกแถว → ยืนยัน → `step2_completed` (ไม่มีส่วนต่าง, `correctionNotes` ยังอยู่สำหรับกล่องตรวจซ้ำ) แล้วเด้งไปหน้าประวัติ (MT เท่านั้น — BP อยู่หน้าเดิม): การ์ด Manager รอดำเนินการ 2 / รอตรวจสอบ 2 / รออนุมัติ 2, 10/03 "รอตรวจสอบ" ✅; เปิด 10/03 อีกครั้ง: กล่อง "รอ Auditor ตรวจสอบ" + ผลตรวจนับ "เสร็จสมบูรณ์ · คาดไว้ 5,536 · ตรงกัน" ✅
> - **รอบ C ส่วน Auditor ตรวจซ้ำ (14 พ.ย. 2569) ✅:** กล่อง "ตรวจสอบซ้ำ — Manager แก้ไขแล้ว / หมายเหตุเดิม: นับเงินถอนใหม่" + badge "ตรวจสอบซ้ำ"; ช่องรายละเอียดว่าง, ช่อง Bank Statement / Auditor นับว่าง, 3 ปุ่มกดไม่ได้; กรอก 7,934 + 5,436 / 100 → "ตรงกัน" ทุกช่อง → ปุ่มเขียวกดได้ → `audited`: progress bar ขั้น "อนุมัติ", badge "ตรวจสอบแล้ว", กล่อง "รอ Owner อนุมัติ", ผลตรวจ "รายการเดินบัญชี: 7,934 ฿ (Auditor กรอก) · ตรวจสอบแล้ว"; ข้อมูล `bankStatementAmount: 7934`, `bankBalanceMatches: true` (BUG-048 ✅ ฝั่งบันทึก) — **MT-3 ครบ**

#### ขั้นตอนการทดสอบ

**Step 1: เปิดหน้า Service (Auditor view)**
- [x] **QuickGlanceSummary** แสดง: วันที่, จำนวนรายการ, สำเร็จ, ค่าบริการ
- [x] **Workflow Progress Bar** ขั้นตอน "Auditor" highlight
- [x] Step 1 + Step 2 แสดงเป็น read-only (ดูได้อย่างเดียว) — เหมือน BP: ไม่มีตาราง Step 1 / Step 2 แยก รายการอยู่ในแถบ "รายการธุรกรรม" ยอด Manager อยู่ในตารางตรวจนับ

**Step 2: ตรวจสอบ Balance Snapshot**
- [x] เห็น 3 cards: Opening Balance → Net Change → Expected Closing
- [x] ตัวเลข Net Change = Closing - Opening (ถูกต้อง) — 3,360 − 6,260 = −2,900
- [x] สีถูกต้อง: + เขียว, - แดง (เห็นฝั่งลบ)

**Step 3: ตรวจสอบ Bank Statement Input**
- [x] เห็นช่องกรอก "ยอด Bank Statement"
- [x] กรอกตัวเลข → แสดง diff กับ Expected Closing Balance (รอบ C: 7,900 → −34)
- [x] ถ้าตรง → badge "✅ ตรงกัน"
- [x] ถ้าไม่ตรง → badge "⚠️ มีส่วนต่าง X บาท" (จริง: แสดงตัวเลข −34 ฿ สีแดง)

**Step 4: ตรวจสอบ Transactions**
- [x] เห็นรายการ transaction ทั้งหมด
- [x] แต่ละแถวมี toggle "มีปัญหา" (default = ปกติ)
- [x] กด toggle → เปลี่ยนเป็น "มีปัญหา" (สีแดง)
- [x] กด eye icon → ดูรายละเอียด transaction

**Step 5: Auditor Cash Verification**
- [x] เห็น **CashVerificationTable** แบบ 5 คอลัมน์
  - คาดหวัง / Manager นับ / Auditor นับ [input] / ส่วนต่าง
- [x] กรอก Auditor นับจริง → ส่วนต่างคำนวณอัตโนมัติ

**Step 6: ทดสอบ 3 ปุ่ม Action**
- [x] เห็น 3 ปุ่ม:
  1. 🔴 "ส่งคืนแก้ไข" → needs_correction
  2. 🟡 "ยืนยันพร้อมหมายเหตุ" → audited_with_issues
  3. 🟢 "ยืนยันการตรวจสอบ" → audited
- [x] กด "ส่งคืนแก้ไข" → ต้องกรอก findings → สถานะ = needs_correction (รอบ C 10/03)
- [x] กด "ยืนยันพร้อมหมายเหตุ" → ต้องกรอก findings → สถานะ = audited_with_issues (รอบ B 08/03)
- [x] กด "ยืนยันการตรวจสอบ" → สถานะ = audited (รอบ A 09/03)

---

### MT-4: Manual Test — Money Transfer Owner Flow

> **Login ด้วย:** Owner  
> **เลือกวันที่:** status = audited หรือ audited_with_issues
>
> **แผน (14 พ.ย. 2569, ข้อมูลจาก MT-3):** รอบ A 09/03 (`audited`) → อนุมัติ; รอบ B 08/03 (`audited_with_issues`) → อนุมัติพร้อมหมายเหตุ; รอบ C 10/03 (`audited`) → ขอให้แก้ไข → Manager → Auditor → Owner อนุมัติ
> - **รอบ A 09/03 (14 พ.ย. 2569) ✅:** การ์ด Step 1: ยอดโอน 3,300 · ยอดถอน 400 · ฝากเงิน "-" · ค่าบริการ 50 · ยกเลิก 0 รายการ, badge "5 / 5 รายการ สำเร็จ", ตารางรายละเอียดมีเวลา (21:49 → 21:59) เรียงตามเวลา ✅ (BUG-035 ข้อ 3); การ์ด Step 2: คาดหวัง 2,950 / นับจริง 2,950 / ส่วนต่าง 0 "ตรงกัน" ✅; การ์ด Audit: "ผ่าน", Auditor "พรทิพย์ เรือนสุข" (BUG-029 ✅ ฝั่ง MT), รายการที่ตรวจ 5, พบปัญหา 0 — "ยอดรายการเดินบัญชี" ขึ้น 0 ฿ ทั้งที่ไม่ได้กรอก (BUG-051); รายละเอียด Step 2 "ไม่มีหมายเหตุ" ✅; รายละเอียด Audit "ยอดรายการเดินบัญชีตรงกัน ⚠️ ไม่ตรงกัน" ✅ (ข้อมูลแก้เป็น `false` ใน PR #169 / BUG-048); กาง/ยุบการ์ดได้ ✅; ยังไม่เลือก = ปุ่มสีเทา "เลือกการตัดสินใจ" ✅ (BUG-028 ✅ ฝั่ง MT); "อนุมัติ" → หน้าต่าง "ยืนยันการอนุมัติ?" → `approved`, กล่อง "อนุมัติแล้ว ✅ วันที่ 09/03/2569 — ได้รับการอนุมัติเรียบร้อยแล้ว", progress bar ซ่อนเมื่ออนุมัติแล้ว (เหมือน BP) — กล่องอนุมัติไม่บอกชื่อผู้อนุมัติ/เวลา ต่างจาก BP เพราะ MT บันทึก `completedByName: 'Owner'` ตายตัว (BUG-052)
> - **รอบ B 08/03 (21 พ.ย. 2569) ✅:** badge "ตรวจสอบแล้ว (มีปัญหา)", progress bar ขั้น "อนุมัติ"; การ์ด Step 1: ยอดโอน 8,500 · ยอดถอน 0 · ฝากเงิน "-" · ค่าบริการ 90 · ยกเลิก 0, เวลา 16:15 → 21:15 เรียงถูก; การ์ด Step 2 "มีส่วนต่าง": 8,590 / 8,490 / −100 + หมายเหตุ Manager "เงินสดขาด 100 บาท ทอนลูกค้าเกิน"; การ์ด Audit "มีปัญหา": พบปัญหา 1 รายการ, "ไม่ตรงกัน", หมายเหตุ Auditor + ปัญหาที่พบ "เงินสดขาด 100" (ยอดรายการเดินบัญชี 0 ฿ = BUG-051); "อนุมัติพร้อมหมายเหตุ" → ช่องหมายเหตุโผล่, ว่าง = ปุ่มกดไม่ได้, พิมพ์ "รับทราบเงินขาด 100" = ปุ่มเขียว → ยืนยัน → หน้าประวัติ 08/03 **"อนุมัติแล้ว (มีหมายเหตุ)"**; ข้อมูล `workflowStatus: approved_with_notes`, `ownerApproval.status: approved_with_notes`, `ownerNotes: รับทราบเงินขาด 100` (BUG-035 ข้อ 2 ✅); การ์ดหน้าประวัติ Owner 2 / 1 / 1, 10/03 ปุ่ม "อนุมัติ"
> - **รอบ C 10/03 (21 พ.ย. 2569) ✅:** Owner: การ์ด Step 1 ยอดโอน 5,526 · ยอดถอน 90 · ฝากเงิน 10,000 · ค่าบริการ 110 · ยกเลิก 1 (พื้นแดง), "9 / 10 รายการ สำเร็จ", เวลาเรียงตามลำดับ; Step 2 "ตรงกัน" 5,536 / 5,536 / 0 "ไม่มีหมายเหตุ"; Audit "ผ่าน", ยอดรายการเดินบัญชี 7,934 ฿, "✅ ตรงกัน" (BUG-048 ✅ การ์ด Owner), กล่อง "หมายเหตุส่งคืนแก้ไข: นับเงินถอนใหม่" (จากรอบ Auditor ส่งคืน); "ขอให้แก้ไข" + "ตรวจรายการฝากเงินใหม่" → ปุ่มแดง "ส่งคืนแก้ไข" → `needs_correction`: การ์ดอนุมัติหาย, progress bar ขั้น "บันทึก", badge "ส่งกลับแก้ไข", banner "รอแก้ไข — ส่งคืนให้ Manager แก้ไขแล้ว — รอ Manager ตรวจนับเงินสดใหม่ / **เหตุผล: ตรวจรายการฝากเงินใหม่**" (BUG-044 ✅ MT); Manager: หน้าประวัติ 3 / 1 / 0, 10/03 "ส่งกลับแก้ไข" ปุ่ม "แก้ไข"; กล่อง "ส่งกลับให้แก้ไข — **Owner** ส่งคืน" → ยืนยัน Step 1 → "ตรวจนับใหม่ — Owner ส่งคืน" → 5,436 / 100 → `step2_completed`; Auditor: หน้าประวัติ 2 / 0, 10/03 "ตรวจสอบ"; "ตรวจสอบซ้ำ — หมายเหตุเดิม: ตรวจรายการฝากเงินใหม่" → 7,934 + 5,436 / 100 → `audited`; Owner: อนุมัติ → `approved`, หน้าประวัติ 10/03 "อนุมัติแล้ว" ครบวง; ข้อมูล `needsCorrectionFrom: audited`, `correctionRequestedBy: owner` — **MT-4 ครบ**

#### ขั้นตอนการทดสอบ

**Step 1: เปิดหน้า Service (Owner view)**
- [x] **QuickGlanceSummary** แสดงข้อมูลครบ
- [x] **Workflow Progress Bar** ขั้นตอน "Owner" highlight

**Step 2: ตรวจสอบ Expandable Summary Cards**
- [x] เห็น 3 cards:
  1. **Step 1 Card** ("Manager บันทึกรายการ") — มี badge แสดงจำนวนรายการ
  2. **Step 2 Card** ("Manager ตรวจนับเงิน") — มี badge "ตรงกัน ✅" หรือ "มีส่วนต่าง ⚠️"
  3. **Audit Card** ("ผลการตรวจสอบ Auditor") — มี badge "ผ่าน ✅" หรือ "มีปัญหา ⚠️"
- [x] กด card → expand → เห็นรายละเอียดใน card
- [x] กดอีกครั้ง → collapse

**Step 3: ตรวจสอบ Decision Card (Radio Card)**
- [x] เห็น 3-column radio card:
  1. 🟢 "อนุมัติ" (green border)
  2. 🔵 "อนุมัติพร้อมหมายเหตุ" (blue border)
  3. 🔴 "ขอให้แก้ไข" (red border)
- [x] **"ขอให้แก้ไข" ใช้ได้เสมอ** (ไม่มีเงื่อนไข disabled)
- [x] เลือก "อนุมัติพร้อมหมายเหตุ" → ต้องกรอก notes (รอบ B 08/03)
- [x] เลือก "ขอให้แก้ไข" → ต้องกรอก notes
- [x] กด Submit → สถานะเปลี่ยนตาม decision ("อนุมัติ" → `approved` ✅ รอบ A 09/03; "อนุมัติพร้อมหมายเหตุ" → `approved_with_notes` ✅ รอบ B 08/03; "ขอให้แก้ไข" → `needs_correction` ✅ รอบ C 10/03)

**Step 4: ทดสอบ Needs Correction Flow**
- [x] เลือก "ขอให้แก้ไข" → กรอก notes → Submit
- [x] สถานะ = needs_correction
- [x] Login เป็น Manager → เห็น banner "ส่งกลับแก้ไข" + เหตุผล
- [x] Manager แก้ไข → ส่ง → Auditor ตรวจใหม่ → Owner อนุมัติ

---

### BP-1: Manual Test — Bill Payment History Page

> **หน้าที่ทดสอบ:** `/finance/bill-payment-history`  
> **ทดสอบ 3 role เหมือน MT-1**

#### ขั้นตอนการทดสอบ

> ผลรอบ 1 (4-5 พ.ย. 2569): ✅ ผ่าน Step 1-6 — Manager: การ์ด 1/0/0 (03-04 needs_correction), กรองการ์ดได้, ปุ่ม ทำงาน/แก้ไข/ดูรายละเอียด ไปถูกวัน; เพิ่มรายการ + เตือนวันย้อนหลัง ✅; Auditor: 2 การ์ด 0/0, กรองแล้วขึ้น "ไม่มีรายการที่ตรงกัน"; Owner: 3 การ์ด 2/0/0, ทุกแถว "ดูรายละเอียด"; MT (Owner) การ์ด 2/4/0 — พบ BUG-041~045 (ทุกตัวเป็นทั้ง MT และ BP)

**Step 1-5: เหมือน MT-1 แต่สำหรับ Bill Payment**

- [x] เปิดหน้า Bill Payment History
- [x] เห็น Pending Inbox cards 3 role (Manager/Owner เห็น 3 การ์ด, Auditor เห็น 2 การ์ด — ไม่มี "รอดำเนินการ" เหมือน MT)
- [x] ตาราง มี columns เหมือน MT
- [x] Status Badge สีถูกต้อง
- [x] ปุ่ม Action → **navigate ไป URL เดียว** `/finance/bill-payment-service?date=X` (ทุก role ไป URL เดียวกัน) — ปุ่ม "ตรวจสอบใหม่" ของ Auditor บน needs_correction ไม่ควรมี (BUG-043); แค่เปิดหน้า Service ก็สร้างแถววันใหม่ (BUG-042)

**Step 6: เปรียบเทียบกับ MT**
- [x] Layout, สี, spacing เหมือน MT History Page — ต่างกันที่ breadcrumb: MT "บริการโอนเงิน", BP "ประวัติบริการรับชำระบิล"; ปุ่มใน modal เพิ่มรายการติดกันทั้งคู่ (BUG-041)
- [x] Pending Inbox cards format เดียวกัน — แต่นับสถานะต่างกัน (BUG-043)
- [x] Status badge ใช้สีเดียวกันสำหรับ status เดียวกัน (กำลังบันทึก เหลือง, อนุมัติแล้ว เขียว)

---

### BP-2: Manual Test — Bill Payment Service Page (Manager Flow)

> **หน้าที่ทดสอบ:** `/finance/bill-payment-service?date=YYYY-MM-DD`  
> **Login ด้วย:** Manager  
> **เปรียบเทียบกับ:** MT-2

#### ขั้นตอนการทดสอบ

**Step 1: เปิดหน้า Service วันใหม่**
- [x] **Workflow Progress Bar:** เห็น 4 ขั้นตอน เหมือน MT
- [ ] **Opening Balance Alert:** เห็นข้อความเตือน — ยังไม่ได้ส่งรูป/ยืนยัน

**Step 2: ตั้ง Opening Balance**
- [x] กดปุ่ม → modal → "ยกยอดจากวันก่อน" / "กำหนดเอง" — ทดสอบ "ยกยอดจากวันก่อน" (2026-04-02 ได้ 2,300 = ยอดปิด 04-01); "กำหนดเอง" ยังไม่ได้ลอง
- [x] Submit → Alert หายไป → Balance Cards อัปเดต

**Step 3: ตรวจสอบ Balance Cards (BP)**
- [x] **CompactBalanceSummary:** แถวบน 4 cards (เงินเริ่มต้น, รวมรับชำระ, เงินในบัญชีคงเหลือ, เงินสดคงเหลือ)
- [x] แถวล่าง (expandable): รวมฝากเงิน, ค่าธรรมเนียม
- [ ] ปุ่ม expand/collapse ทำงาน — เห็นปุ่ม "ดูเพิ่ม" หลังยืนยัน Step 1 แต่ยังไม่ได้กด

**Step 4: ตรวจสอบ Quick Actions (BP)**
- [x] เห็น 3 ปุ่ม: ⭐ รายการโปรด / 📄 รับชำระบิล / 💰 ฝากเงิน
- [x] กด "รับชำระบิล" → Transaction Form → type = bill_payment
- [x] กด "ฝากเงิน" → Transaction Form → type = owner_deposit
- [ ] Disabled เมื่อยังไม่ตั้ง Opening Balance — ยังไม่ได้ยืนยัน

**Step 5: บันทึก Bill Payment Transaction**
- [x] เลือก type = "รับชำระบิล" (ปุ่ม — BUG-018)
- [x] เลือกประเภทบิล (สาธารณูปโภค/โทรคมนาคม/สินเชื่อ/อื่นๆ)
- [x] กรอก จำนวนเงิน → **Auto Commission** คำนวณอัตโนมัติ
- [ ] กดปุ่ม toggle "อัตโนมัติ/กำหนดเอง" → เปลี่ยนโหมด commission — ยังไม่ได้ลอง
- [x] กรอกชื่อลูกค้า
- [x] กด Submit → เพิ่มในตาราง (เข้าคิวรอดำเนินการ)

**Step 6: ทดสอบคิว Draft (BP)**
> คิว draft แบบเดียวกับ MT-2 Step 6 (สเปก `docs/REQUIREMENTS/DRAFT_QUEUE_AND_CASH_LOAN.md`)
> ผลรอบ 1 (17 ต.ค. 2569, วันที่ 2026-04-01 — เริ่ม: บัญชี 3,300): บันทึก 2,000 + 1,500 เข้าคิว ยอดไม่เปลี่ยน ✅, tab "ยกเลิก" ✅ — ระหว่างทางปรับฟอร์ม/modal รายการโปรด BP (BUG-012) + เปลี่ยนประเภทบิล "ประกัน" → "สินเชื่อ"
> ผลรอบ 2 (19 ต.ค. 2569): ✅ ผ่าน 8/8 — รายการโปรด "ค่าไฟน้ำทดสอบ" (ยอดคงที่ 300) เข้าคิว → ดำเนินการ 2,000 (บัญชี 1,300, เงินสด 2,020) → 1,500 dialog "ดำเนินการไม่ได้" ขาด 200 → ฝาก 1,000 สำเร็จทันที (2,300) → ดำเนินการ 1,500 (800, เงินสด 3,540) → แก้ไขรายการโปรดในคิวเป็น 350 ยังอยู่ในคิว → ยกเลิก (ยอดไม่เปลี่ยน) → เพิ่ม 100 เข้าคิวแล้วลบได้ → tab ทั้งหมด 5 = สำเร็จ 3 + ยกเลิก 2; checklist Step 1 ผ่านครบ — พบ BUG-013 (ฟอร์มฝากเงินมีช่องชื่อลูกค้า) — แก้ + ทดสอบผ่านวันเดียวกัน; ยืนยันฟอร์มแก้ไขรายการในคิวไม่มีตัวเลือกสถานะ (ค่าธรรมเนียมเปิดมาเป็นโหมด "กำหนดเอง" = ค่าที่บันทึกไว้) — ลบ draft 300 ที่ใช้ทดสอบแล้ว ไม่มีรายการค้าง
- [x] ฟอร์มรายการใหม่ไม่มีตัวเลือกสถานะ — รับชำระบิลแสดงข้อความเข้าคิว + ปุ่ม "บันทึกเข้าคิว"
- [x] บันทึกรับชำระบิล → เข้าคิว "รอดำเนินการ" (ยอดยังไม่เปลี่ยน); รายการโปรดก็เข้าคิวเหมือนกัน
- [x] ฝากเงิน → "สำเร็จ" ทันที (ไม่เข้าคิว)
- [x] กด "ดำเนินการ" (ยอดในบัญชีพอ) → สำเร็จ + ยอดอัปเดต
- [x] กด "ดำเนินการ" (ยอดในบัญชีไม่พอ) → dialog "ดำเนินการไม่ได้": "ยอดในบัญชีไม่พอ (ขาด X)"
- [x] กด "ยกเลิก" → ยืนยัน → สถานะ "ยกเลิก" ไม่กระทบยอด
- [x] แก้ไขรายการในคิว → ไม่มีตัวเลือกสถานะ และยังอยู่ในคิวหลังบันทึก
- [x] ลบรายการในคิวได้

**Step 7: ทดสอบ Status Change (BP)**
> ⚠️ หมายเหตุ: เหมือน MT-2 Step 7 — ปุ่ม ⋮ ถูกลบออกแล้ว (PR #149)
> การเปลี่ยนสถานะทำผ่าน Edit Modal (ปุ่มดินสอ) เท่านั้น
> ตัวเลือกสถานะแสดงเฉพาะตอนแก้ไขรายการที่ออกจากคิวแล้ว: สำเร็จ / พักรายการ / ยกเลิก (ไม่มี "รอดำเนินการ" — คิว draft)
> ช่อง "เหตุผล/หมายเหตุสถานะ" แสดงอัตโนมัติเมื่อเลือก on_hold/cancelled แต่ไม่ใช่ required
> ผล (19 ต.ค. 2569, 2026-04-01): รายการ 1,500 สำเร็จ → พักรายการ (บัญชี 800 → 2,300, รวมรับชำระ 3,500 → 2,000, เงินสด 3,540 → 2,020, ค่าธรรมเนียม 40 → 20) → สำเร็จ (กลับเป็น 800) → ยกเลิก (2,300); ตัวเลือกสถานะมีแค่ สำเร็จ / พักรายการ / ยกเลิก + ช่องเหตุผลแสดงเมื่อเลือกพัก/ยกเลิก ✅
- [x] ที่แถว transaction → กดปุ่มดินสอ (แก้ไข) → เปลี่ยนสถานะในฟอร์ม
- [x] completed ↔ on_hold → บันทึกสำเร็จ (ช่องเหตุผลแสดง แต่ไม่ required)
- [x] → cancelled → บันทึกสำเร็จ (ช่องเหตุผลแสดง แต่ไม่ required)
- [x] ปุ่มแก้ไขแสดงเฉพาะสถานะ `step1_in_progress` / `needs_correction` — สถานะอื่นแก้ไขไม่ได้ (workflow edit gate) — ✅ ผ่าน 19 ต.ค. 2569 — หลังยืนยัน Step 1 ปุ่มแก้ไข/ลบเป็นสีเทา

**Step 8: Filter Tabs + Pagination (BP)**
> ผล (20 ต.ค. 2569, 2026-04-02): 11 รายการ → หน้า 1 มี 10 รายการ "หน้า 1 จาก 2", กด ถัดไป → หน้า 2 มีรายการที่ 11 ✅; tabs 5 อัน (รวม "ยกเลิก" จาก BUG-010) นับถูก ✅
- [x] เหมือน MT: 4 tabs + pagination 10/page (ตอนนี้ 5 tabs)

**Step 9: Favorites (BP)**
> ผล (19 ต.ค. 2569): แก้ไขรายการโปรดเป็นสินเชื่อ ยอดคงที่ 1,500 → เลือกแล้วค่าธรรมเนียม 20 (อัตราใหม่ PR #154) ✅, ลบรายการโปรดมีข้อความยืนยันก่อนลบ ✅ — พบ BUG-014 (modal ไม่มีปุ่ม ✕ ปิด)
- [x] กดปุ่ม "รายการโปรด" → Favorite Modal
- [ ] 5 tabs, max 10 per tab — เห็น 5 tabs แล้ว; ยังไม่ได้ลองเพิ่มเกิน 10
- [x] เพิ่ม/แก้ไข/ลบ Favorite
- [x] เลือก → auto-fill (customerName, billType, amount, commission)

**Step 10: Step 1 Checklist (BP)**
> ผล (19 ต.ค. 2569, 2026-04-01): checklist 4 ข้อเขียวครบ → ยืนยัน → สถานะ "รอตรวจนับ" (`step1_completed`), progress bar ขึ้นขั้นตรวจนับ ✅ — แต่ฟอร์ม Step 2 ไม่แสดง (BUG-015)
- [x] Checklist 4 ข้อ เหมือน MT
- [x] กด "ยืนยันบันทึกรายการ" → status = step1_completed

**Step 11: Cash Verification Step 2 (BP)**
> ผล (19 ต.ค. 2569, 2026-04-01, หลังแก้ BUG-015): ฟอร์มขั้นตอนที่ 2 แสดง (บัญชี 2,300 ไม่ต้องนับ) → กรอก A 2,000 / B 20 ส่วนต่าง 0 → ยืนยัน → `step2_completed` "รอ Auditor ตรวจสอบ" ✅ — กรณีมีส่วนต่าง ✅ 20 ต.ค. 2569 (2026-04-02): ช่องว่าง placeholder 0 → กรอก A 1,000 / B 210 (คาด 1,100 / 110) → A −100 / B +100 ป้ายแดง, รวม 1,210 = 1,210 แต่ป้าย "มีผลต่าง" (BUG-017) → ก่อนพิมพ์หมายเหตุปุ่มยืนยันกดไม่ได้ ✅ → หมายเหตุ "รอตรวจสอบ" → `step2_completed_with_notes`
- [x] **CashVerificationTable** — rows:
  - A. เงินสดรับชำระบิล
  - B. ค่าธรรมเนียมสะสม
- [x] Notes textarea แสดงเสมอ
- [x] กด Submit → status = step2_completed (หรือ step2_completed_with_notes) — ทดสอบทั้ง 2 แบบ

---

### BP-3: Manual Test — Bill Payment Auditor Flow

> **Login ด้วย:** Auditor  
> **เปรียบเทียบกับ:** MT-3
>
> **ผลการทดสอบ (เสร็จ 31 ต.ค. 2569):** แผนเดิม 2 รอบ — ใช้ข้อมูลจาก BP-2
> - **รอบ A — 2026-04-01** (`step2_completed`, ยอดตรง): Snapshot เริ่ม 3,300 → Net −1,000 (บิล −2,000 / ฝาก +1,000) → ปิด 2,300; Bank Statement 2,300 (ลอง 2,200 → −100); ช่อง Auditor นับต้องว่าง (placeholder 0, BUG-020) → นับ A 2,000 / B 20 → "ยืนยันการตรวจสอบ" → `audited`
> - **รอบ B — 2026-04-02** (`step2_completed_with_notes`, Manager นับ A 1,000 / B 210): Snapshot 2,300 → −1,100 → 1,200; Auditor นับ A 1,100 / B 110 → ปุ่ม "ยืนยันพร้อมหมายเหตุ" + "ส่งคืนแก้ไข" ต้อง disabled จนกว่าจะใส่รายละเอียดปัญหา → ใส่รายละเอียด + "ส่งคืนแก้ไข" → `needs_correction` (ล้าง Step 2) → login Manager: เห็นหมายเหตุ, ยืนยัน Step 1 ใหม่, นับใหม่ 1,100 / 110 → `step2_completed` → login Auditor: "ยืนยันพร้อมหมายเหตุ" → `audited_with_issues`
> - รอบ B ขั้นสุดท้ายกดปุ่มเขียวบน 04-02 (ก่อนแก้ BUG-026) จึงทดสอบ "ยืนยันพร้อมหมายเหตุ" ด้วย 2026-01-30 และทดสอบข้อความ `needs_correction` หลังแก้ด้วย 2026-04-03

#### ขั้นตอนการทดสอบ

**Step 1: เปิดหน้า Service (Auditor view)**
- [x] **อยู่ URL เดียวกับ Manager** `/finance/bill-payment-service?date=X` (ไม่ใช่หน้าแยก)
- [x] QuickGlanceSummary + Progress Bar (Auditor highlight)
- [x] การ์ด "ยอดเงิน" + ฟอร์ม "ตรวจสอบบริการรับชำระบิล" รูปแบบเดียวกับ MT (ไม่มีตาราง Step 1 / Step 2 แยก — รายการอยู่ในแถบ "รายการธุรกรรม", ยอด Manager อยู่ในตารางตรวจนับ)

**Step 2: Balance Snapshot (BP)**
- [x] 3 cards: Opening → Net Change → Expected Closing
- [x] Net Change คำนวณถูกต้องตามธรรมชาติ BP — บัญชี **ลด** ตามรับชำระบิล (ร้านจ่ายผ่านแอปธนาคาร), **เพิ่ม** ตามฝากเงิน Owner → Net = ฝาก − รับชำระ

**Step 3: Bank Statement (BP)**
- [x] เทียบกับ Expected Closing Balance (ไม่ใช่ actual cash)
- [x] แสดง diff + badge

**Step 4: Transaction Toggle (BP)**
- [x] Toggle "มีปัญหา" per row (ไม่ใช่ checkbox)
- [x] Eye icon ดูรายละเอียด

**Step 5: Auditor Cash Count (BP)**
- [x] CashVerificationTable 5 คอลัมน์ (คาดหวัง / Manager นับ / Auditor นับ [input] / ส่วนต่าง)
- [x] กรอก Auditor counts

**Step 6: 3 ปุ่ม Action (BP)**
- [x] เหมือน MT: ส่งคืน / ยืนยันพร้อมหมายเหตุ / ยืนยัน
- [ ] ทดสอบแต่ละปุ่ม (รอบ A: "ยืนยันการตรวจสอบ" → `audited` ✅ 31 ต.ค. 2569; ปุ่ม "ส่งคืนแก้ไข" / "ยืนยันพร้อมหมายเหตุ" disabled เมื่อไม่มีรายละเอียด ✅; "ส่งคืนแก้ไข" → `needs_correction` ✅ (04-02); "ยืนยันพร้อมหมายเหตุ" → `audited_with_issues` ✅ (01-30)) → สถานะเปลี่ยนถูกต้อง

---

### BP-4: Manual Test — Bill Payment Owner Flow

> **Login ด้วย:** Owner  
> **เปรียบเทียบกับ:** MT-4
>
> **✅ ผ่านครบ 2 พ.ย. 2569 (PR #161)** — ผลอยู่ใน "บันทึกผลการทดสอบ" และสรุปงานอยู่ที่ `docs/ARCHIVE/SESSION_SUMMARY_2026_11_02_BP4.md`
> - จุดสงสัยจากการอ่านโค้ด ออกเลขใน Bug List แล้ว: BUG-037 ถึง BUG-040 — BUG-038~040 แก้ + ทดสอบผ่าน 4 พ.ย. 2569 (PR #164); BUG-037 ✅ ปิด 30 พ.ย. 2569 (PR #176 + #179)

#### ขั้นตอนการทดสอบ

**Step 1: เปิดหน้า Service (Owner view)**
- [x] **อยู่ URL เดียวกับ Manager/Auditor** (single page)
- [x] QuickGlanceSummary + Progress Bar (Owner highlight)

**Step 2: Expandable Summary Cards (BP)**
- [x] 3 cards เหมือน MT (Step 1 / Step 2 / Audit)
- [x] ใช้ **WorkflowStepSummaryCard** (shared component เดียวกัน)
- [x] Expand/collapse ทำงาน — กางครบ 3 ใบ, ยุบ Step 1 ผ่าน 2 พ.ย. 2569

**Step 3: Decision Card (BP)**
- [x] **OwnerDecisionCard** 3-column radio card เหมือน MT
- [x] "ขอให้แก้ไข" ใช้ได้เสมอ (ไม่มี disabled condition)
- [x] Notes required ตามเงื่อนไข
- [x] Submit → สถานะเปลี่ยนถูกต้อง (รอบ A: "อนุมัติ" → `approved` ✅ 2 พ.ย. 2569 (04-01); รอบ B: "อนุมัติพร้อมหมายเหตุ" → `approved_with_notes` ✅ 2 พ.ย. 2569 (01-30); รอบ C: "ขอให้แก้ไข" → `needs_correction` ✅ 2 พ.ย. 2569 (04-02))

**Step 4: Needs Correction Flow (BP)**
- [x] Owner ส่งกลับ → Manager แก้ → Auditor ตรวจ → Owner อนุมัติ (full loop) ✅ 2 พ.ย. 2569 (04-02)

---

### SHARED-1: Manual Test — Shared Components Consistency

> **เป้าหมาย:** ตรวจว่า MT และ BP ใช้ shared components เดียวกัน ดู/ทำงานเหมือนกัน

#### ขั้นตอนการทดสอบ

**เปิด 2 tabs:** MT Service + BP Service (วันเดียวกัน, login เป็น Manager)

- [ ] **WorkflowProgressBar:** สี, animation, text เหมือนกัน
- [ ] **CompactBalanceSummary:** layout, expand/collapse เหมือนกัน (cards ต่างกันตามข้อมูล)
- [ ] **CashVerificationTable:** format ตาราง, สีส่วนต่าง เหมือนกัน
- [ ] **QuickGlanceSummary:** format เหมือนกัน (label อาจต่างเช่น "ค่าบริการ" vs "ค่าธรรมเนียม")

**เปิด 2 tabs:** MT Service + BP Service (login เป็น Auditor)

- [ ] **BalanceSnapshot:** 3 cards format เหมือนกัน
- [ ] **CashVerificationTable (5 col):** format auditor view เหมือนกัน
- [ ] **Transaction toggle "มีปัญหา":** UI เหมือนกัน

**เปิด 2 tabs:** MT Service + BP Service (login เป็น Owner)

- [ ] **WorkflowStepSummaryCard:** 3 cards format เหมือนกัน
- [ ] **OwnerDecisionCard:** 3-column radio card เหมือนกัน
- [ ] **"ขอให้แก้ไข"** ใช้ได้เสมอในทั้งสอง service

---

### SHARED-2: Manual Test — Workflow Status Consistency

> **เป้าหมาย:** ตรวจว่า status labels/colors/transitions ตรงกัน

| Status | Label (ไทย) | Badge สี | MT | BP |
|---|---|---|---|---|
| `step1_in_progress` | กำลังบันทึก | เหลือง | ☐ ตรง | ☐ ตรง |
| `step1_completed` | รอตรวจนับ | น้ำเงิน | ☐ ตรง | ☐ ตรง |
| `step2_completed` | รอตรวจสอบ | น้ำเงิน | ☐ ตรง | ☐ ตรง |
| `step2_completed_with_notes` | รอตรวจสอบ (มีหมายเหตุ) | น้ำเงิน | ☐ ตรง | ☐ ตรง |
| `audited` | ตรวจสอบแล้ว | ม่วง/indigo | ☐ ตรง | ☐ ตรง |
| `audited_with_issues` | ตรวจสอบแล้ว (มีปัญหา) | ส้ม | ☐ ตรง | ☐ ตรง |
| `approved` | อนุมัติแล้ว | เขียว | ☐ ตรง | ☐ ตรง |
| `approved_with_notes` | อนุมัติแล้ว (มีหมายเหตุ) | เขียว | ☐ ตรง | ☐ ตรง |
| `needs_correction` | ส่งกลับแก้ไข | แดง | ☐ ตรง | ☐ ตรง |

---

## 3. ขั้นตอนที่ 2: Bug Fix

> **ทำโดย:** AI  
> **เมื่อไหร่:** หลังจาก Manual Test เสร็จ → รวบรวม bug list  
> **1 Task = 1 Chat session**

### วิธีรายงาน Bug

เมื่อพบ bug ในขั้นตอนที่ 1 ให้จดตามรูปแบบนี้:

```
BUG-001: [Task ที่พบ] — [อธิบายปัญหาสั้นๆ]
- หน้า: /finance/xxx
- Role: Manager/Auditor/Owner
- ขั้นตอน: Step X → ทำอะไร → คาดหวังอะไร → ได้ผลอะไร
- Screenshot: (ถ้ามี)
- Console Error: (ถ้ามี)
```

### Task Prompts สำหรับ Bug Fix

#### BugFix-1: แก้ Bug รอบแรก

**Skill:** `refactor` + `review-and-refactor`

```
ฉันทดสอบ Manual Test ตามแผน TESTING_PLAN.md เสร็จแล้ว พบ bug ดังนี้:

[วาง bug list ที่จด]

กรุณา:
1. อ่าน bug list ทั้งหมด
2. วิเคราะห์สาเหตุของแต่ละ bug
3. แก้ไข bug ทั้งหมด
4. รัน vitest run เพื่อตรวจว่า test เดิมยังผ่าน
5. ถ้า bug เกี่ยวข้องกับ logic สำคัญ ให้เขียน unit test เพิ่ม

อ้างอิง: docs/PROGRESS/TESTING_PLAN.md
```

#### BugFix-2: แก้ Bug รอบสอง (ถ้ามี)

ทดสอบ Manual Test อีกรอบ → ถ้ายังมี bug → ทำซ้ำจน clear

---

## 4. ขั้นตอนที่ 3: E2E Playwright

> **ทำโดย:** AI  
> **เมื่อไหร่:** หลัง Bug Fix เสร็จ + Manual Test ผ่านทั้งหมด  
> **Skill:** `webapp-testing`  
> **1 Task = 1 Chat session**

### สิ่งที่ต้องเตรียมก่อน E2E

1. **ติดตั้ง Playwright** (ยังไม่มีในโปรเจค)
2. **สร้าง test data fixtures** (seed data สำหรับ E2E)
3. **สร้าง auth helpers** (login function per role)

### Task Prompts สำหรับ E2E

#### E2E-1: Setup Playwright + Auth Helpers

**Skill:** `webapp-testing`

```
ฉันต้องการ setup Playwright สำหรับ E2E testing ในโปรเจค Nuxt 4

โปรเจคนี้:
- ใช้ Nuxt 4 (dev server: http://localhost:3000)
- Auth: Firebase Auth (email/password)
- 3 Roles: Manager, Auditor, Owner
- Data: JSON files (public/data/) — dev mode
- ยังไม่มี Playwright ในโปรเจค

สิ่งที่ต้องทำ:
1. ติดตั้ง @playwright/test
2. สร้าง playwright.config.ts
3. สร้าง tests/e2e/ directory structure
4. สร้าง tests/e2e/helpers/auth.ts — login helper per role
5. สร้าง tests/e2e/helpers/navigation.ts — common navigation helpers
6. สร้าง tests/e2e/fixtures/ — test data setup/teardown
7. เขียน smoke test: login → navigate to home → verify

ทดสอบว่า Playwright สามารถ:
- เปิด browser → ไป localhost:3000
- Login สำเร็จ
- Navigate ไปหน้าต่างๆ ได้

อ้างอิง: docs/PROGRESS/TESTING_PLAN.md (ขั้นตอน 3: E2E)
```

#### E2E-2: Money Transfer Happy Path

**Skill:** `webapp-testing`

```
ฉันต้องการเขียน E2E test สำหรับ Money Transfer full happy path

อ่าน:
- tests/e2e/helpers/ (auth + navigation helpers จาก E2E-1)
- docs/PROGRESS/TESTING_PLAN.md (ดู MT-2, MT-3, MT-4)

เขียน test ที่ tests/e2e/money-transfer/happy-path.spec.ts:

Test Flow:
1. Login เป็น Manager
2. ไป History → เพิ่มรายการวันใหม่
3. ตั้ง Opening Balance (manual)
4. บันทึก transaction 2-3 รายการ
5. ตรวจ balance cards อัปเดต
6. ทำ Step 1 Completion (checklist ครบ → กดยืนยัน)
7. ทำ Cash Verification (กรอกตัวเลข → submit)
8. Logout → Login เป็น Auditor
9. เปิดวันเดียวกัน → ตรวจ Balance Snapshot
10. กรอก Bank Statement + Auditor Cash Count
11. กด "ยืนยันการตรวจสอบ"
12. Logout → Login เป็น Owner
13. เปิดวันเดียวกัน → ตรวจ Summary Cards
14. เลือก "อนุมัติ" → Submit
15. Verify status = approved

ใช้ data-testid selectors เมื่อเป็นไปได้
Capture screenshot ทุก step สำคัญ

อ้างอิง: docs/PROGRESS/TESTING_PLAN.md
```

#### E2E-3: Bill Payment Happy Path

**Skill:** `webapp-testing`

```
ฉันต้องการเขียน E2E test สำหรับ Bill Payment full happy path

(เหมือน E2E-2 แต่สำหรับ Bill Payment)

Test Flow:
1. Login เป็น Manager
2. ไป BP History → เพิ่มรายการวันใหม่
3. ตั้ง Opening Balance
4. บันทึก bill payment transaction 2-3 รายการ (ตรวจ auto commission)
5. ทดสอบ Favorites (เพิ่ม + ใช้งาน)
6. Step 1 Checklist → ยืนยัน
7. Cash Verification → submit
8. Auditor flow (login → review → ยืนยัน)
9. Owner flow (login → approve)
10. Verify status = approved

สร้างที่: tests/e2e/bill-payment/happy-path.spec.ts

อ้างอิง: docs/PROGRESS/TESTING_PLAN.md
```

#### E2E-4: Needs Correction + Edge Cases

**Skill:** `webapp-testing`

```
ฉันต้องการเขียน E2E tests สำหรับ needs_correction flow และ edge cases

Test 1: MT Needs Correction
- Manager → Auditor → Owner "ขอแก้ไข" → Manager แก้ → Auditor ตรวจใหม่ → Owner อนุมัติ

Test 2: BP Needs Correction
- เหมือน Test 1 แต่สำหรับ Bill Payment

Test 3: Auditor with Issues
- Auditor กด "ยืนยันพร้อมหมายเหตุ" → Owner เห็น badge "มีปัญหา" → อนุมัติพร้อมหมายเหตุ

Test 4: Draft Transaction Flow
- Manager บันทึก transaction → เข้าคิว draft → ดำเนินการ (complete) / ยกเลิก → verify ยอด

สร้างที่: tests/e2e/workflows/correction-flow.spec.ts

อ้างอิง: docs/PROGRESS/TESTING_PLAN.md
```

#### E2E-5: Shared Components Visual Consistency

**Skill:** `webapp-testing`

```
ฉันต้องการเขียน E2E tests สำหรับตรวจ visual consistency ระหว่าง MT และ BP

Test Flow:
1. Login → ไป MT Service → screenshot ทุก section
2. ไป BP Service (วันเดียวกัน) → screenshot ทุก section
3. เปรียบเทียบ screenshots (manual review)

Sections ที่ต้อง capture:
- Progress Bar
- Balance Summary Cards
- Cash Verification Table
- Auditor view
- Owner view (Summary Cards + Decision Card)

สร้างที่: tests/e2e/visual/consistency.spec.ts
Screenshots บันทึกที่: tests/e2e/screenshots/

อ้างอิง: docs/PROGRESS/TESTING_PLAN.md
```

---

## 5. Task Breakdown — สรุปทั้งหมด

| # | Task ID | ชื่อ Task | ทำโดย | Skill | สถานะ |
|---|---|---|---|---|---|
| 1 | MT-1 | MT History Page Manual Test | คุณ | — | ✅ |
| 2 | MT-2 | MT Service Manager Flow | คุณ | — | ✅ |
| 3 | MT-3 | MT Auditor Flow | คุณ | — | ✅ |
| 4 | MT-4 | MT Owner Flow | คุณ | — | ✅ |
| 5 | BP-1 | BP History Page Manual Test | คุณ | — | ✅ |
| 6 | BP-2 | BP Service Manager Flow | คุณ | — | ✅ (ข้อย่อยค้าง ดูผล) |
| 7 | BP-3 | BP Auditor Flow | คุณ | — | ✅ |
| 8 | BP-4 | BP Owner Flow | คุณ | — | ✅ |
| 9 | SHARED-1 | Shared Components Consistency | คุณ | — | ☐ |
| 10 | SHARED-2 | Workflow Status Consistency | คุณ | — | ☐ |
| 11 | BugFix-1 | Bug Fix รอบ 1 | AI | `refactor` / `review-and-refactor` | ☐ |
| 12 | BugFix-2 | Bug Fix รอบ 2 (ถ้ามี) | AI | `refactor` / `unit-test-vue-pinia` | ☐ |
| 13 | E2E-1 | Setup Playwright + Auth | AI | `webapp-testing` | ☐ |
| 14 | E2E-2 | MT Happy Path E2E | AI | `webapp-testing` | ☐ |
| 15 | E2E-3 | BP Happy Path E2E | AI | `webapp-testing` | ☐ |
| 16 | E2E-4 | Correction + Edge Cases E2E | AI | `webapp-testing` | ☐ |
| 17 | E2E-5 | Visual Consistency E2E | AI | `webapp-testing` | ☐ |

**รวม 17 Tasks** (10 Manual + 2 Bug Fix + 5 E2E)

---

## 6. บันทึกผลการทดสอบ

### Manual Test Results

| Task | วันที่ทดสอบ | ผลลัพธ์ | จำนวน Bug | หมายเหตุ |
|---|---|---|---|---|
| MT-1 | 15 เม.ย. 2569 | ✅ ผ่าน | 3 (แก้แล้ว) | PR #143, #144 — แก้ status labels/colors, เพิ่ม card filtering, แก้ column header |
| MT-2 | 15-27 เม.ย. 2569, 16-17 ต.ค. 2569, 3 พ.ย. 2569 | ✅ ผ่าน (Step 1-11) — Step 6 คิว draft 14/14, Step 8 pagination + tab ยกเลิก, Step 11 ทั้งยอดตรง (2026-03-11) และมีผลต่าง (2026-03-08); ทดสอบซ้ำ 3 พ.ย. บนวันที่ 2026-10-17: BUG-001, BUG-002, BUG-003 ผ่าน | 11 (BUG-001~005, 007~011); BUG-006 ไม่เกิดจริง | PR #147, #149, #153 (คิว draft + BUG-004/007/008/009/010/011) |
| MT-3 | 14 พ.ย. 2569 | ✅ ผ่าน Step 1-6 — รอบ A 09/03 → `audited`; รอบ B 08/03 → `audited_with_issues` (toggle + รายละเอียดรายการ); รอบ C 10/03 (หลัง PR #169) → Bank Statement + กติกาปุ่มแบบ BP → Auditor ส่งคืน → `needs_correction` (ล้าง Step 2) → Manager ยืนยัน Step 1 + นับใหม่ → Auditor ตรวจซ้ำ → `audited` | BUG-049, BUG-050; BUG-026 (MT) + BUG-048 แก้ใน PR #169 — ผ่าน | PR #168, #169 |
| MT-4 | 14 + 21 พ.ย. 2569 | ✅ ผ่าน Step 1-4 — รอบ A 09/03 อนุมัติ → `approved`; รอบ B 08/03 อนุมัติพร้อมหมายเหตุ → `approved_with_notes`; รอบ C 10/03 ขอให้แก้ไข → Manager (Owner ส่งคืน) → Auditor ตรวจซ้ำ → Owner อนุมัติ → `approved` | BUG-051, BUG-052 (Low) | PR #168, #169 |
| BP-1 | 4-5 พ.ย. 2569 | ✅ ผ่าน Step 1-6 — 3 role (Manager 1/0/0, Auditor 0/0, Owner 2/0/0 หลังเกิดแถว 04/11 จาก BUG-042), กรองการ์ด, ปุ่มจัดการ, เพิ่มรายการ + เตือนย้อนหลัง, เทียบ MT | 5 (BUG-041~045, ทั้ง MT + BP) — แก้ + ทดสอบผ่าน 14 พ.ย. 2569 (BUG-044 ฝั่ง MT รอ MT-4) | PR #166 |
| BP-2 | 17-20 ต.ค. 2569 | ✅ ผ่าน Step 1-11 — Step 6 คิว draft ✅ 8/8, Step 1-5 ✅ (เหลือย่อย: alert ก่อนตั้งยอด, กำหนดเอง, expand/collapse, disabled ก่อนตั้งยอด, toggle ค่าธรรมเนียม), Step 6-8 ✅, Step 9 ✅ (ยกเว้น max 10/tab), Step 10-11 ✅ ทั้งยอดตรง (04-01) และมีผลต่าง (04-02) | 9 (BUG-012~020 แก้ + ทดสอบผ่านบน BP; MT ยังไม่ได้ดู BUG-016/019) | PR #153, #154 (ค่าธรรมเนียมสินเชื่อ), #156, #157 |
| BP-3 | 31 ต.ค. 2569 | ✅ ผ่าน Step 1-6 — ยืนยัน → `audited` (04-01), ส่งคืน → Manager แก้ → กลับ Auditor (04-02, 04-03), ยืนยันพร้อมหมายเหตุ → `audited_with_issues` (01-30) | BUG-021~026 | #159 |
| BP-4 | 2 พ.ย. 2569, 4 พ.ย. 2569 | ✅ ผ่าน Step 1-4 — อนุมัติ → `approved` (04-01), อนุมัติพร้อมหมายเหตุ → `approved_with_notes` (01-30), ส่งคืนครบวง → `approved` (04-02), ส่งคืน → `needs_correction` (04-03); ทดสอบซ้ำ 4 พ.ย. บน 04-03 (นับบิลขาด 50 → Auditor พร้อมหมายเหตุ → Owner ส่งคืน): BUG-038, BUG-039, BUG-040 ผ่าน | BUG-027~034 (BP); BUG-035 ฝั่ง MT ยังเปิด | PR #161 |
| PR 3 (BP บน Firestore) — ทดสอบซ้ำบน JSON | 7 ธ.ค. 2569 | ✅ ผ่าน A–F (E4 ข้าม — มี unit test) — BP 04/04/2569 วันใหม่ แต่ละ role คนละบัญชี: ยกมา 10,000 → ฝาก 2,000 → บิล 1,500/20 เข้าคิว (ยอดไม่เปลี่ยน) → ดำเนินการ → บัญชี 10,500 · เงินสด 1,520 ✅; บิล 20,000 → "ยอดในบัญชีไม่พอ (มี 10,500 ฿ ขาด 9,500 ฿)" ยอดไม่เปลี่ยน ✅; แก้ / ลบ / ยกเลิกรายการในคิว → ยอดไม่เปลี่ยน, รายการยกเลิกยังอยู่ (`cancelled`) ✅; F5 ข้อมูลครบ ✅; รายการโปรด เพิ่ม / แก้ / ลบ ✅ (พบ BUG-061); Step 1 (3 / สำเร็จ 2 / ยกเลิก 1 / 3,500 / 20) → ล็อกแก้ไข ✅; Step 2 นับบิล 1,400 → `step2_completed_with_notes` ✅; Auditor ส่งคืน → Manager เห็นเหตุผล, Step 2 + ผลตรวจเดิมถูกล้าง → ยืนยัน Step 1 + นับ 1,500 → `step2_completed` ✅; Auditor ยืนยัน (ป้าย "ตรวจสอบซ้ำ") → `audited` → Owner ส่งคืน (`needsCorrectionFrom: audited`) → วนใหม่ → Owner อนุมัติ → `approved` ✅ (ผู้ทำแต่ละ Step มาจาก token); 05/04/2569 ยกยอด 10,500 (`carryover`) ✅ — ตรวจทุกข้อเทียบ `public/data` | 1 (BUG-061, Low — มีมาก่อน; แก้ใน PR #190) | PR #188, #189 (ข้อมูลทดสอบ) |
| PR 5 (ทุก route ต้อง login + Daily Sales / admin ตรวจสิทธิ์) — ทดสอบบน JSON | | ☐ ผ่าน / ☐ ไม่ผ่าน — ☐ A: login แต่ละ role (Manager / Auditor / Owner / Cashier) → เมนูด้านข้างขึ้น, หน้า MT / BP / ประวัติ โหลดข้อมูลได้ (GET ต้องมี token แล้ว) ☐ B: Daily Sales — Auditor เพิ่มรายการ → สำเร็จ, `submittedBy` = uid ของ Auditor; Manager แก้ไขได้; Owner อนุมัติ → `approvedBy` = uid ของ Owner; Cashier ไม่มีปุ่มเพิ่ม (ถ้าเรียกตรงได้ 403) ☐ C: Owner — หน้า /admin/access-control แก้สิทธิ์ role + แก้ผู้ใช้ + ตั้งสิทธิ์หน้าเมนูได้; หน้าตั้งค่าค่าธรรมเนียมบันทึกได้ (`updatedBy` = ชื่อ Owner) ☐ D: หน้า login ไม่มีกล่องบัญชีทดสอบ / ปุ่ม Setup แล้ว; เปิด /setup → ไม่พบหน้า ☐ E: logout แล้วเปิด `/api/money-transfer/summaries` ในเบราว์เซอร์ → 401 — ตรวจทุกข้อเทียบ `public/data` | | PR #197 (merged 8 ธ.ค. 2569) |
| SHARED-1 | | ☐ ผ่าน / ☐ ไม่ผ่าน | | |
| SHARED-2 | | ☐ ผ่าน / ☐ ไม่ผ่าน | | |

### Bug List

| Bug ID | Task | อธิบาย | Severity | สถานะ |
|---|---|---|---|---|
| BUG-001 | MT-2 Step 8 | ฟอร์มแก้ไขรายการที่ **completed** แสดงยอดเงินสดก่อน/หลังผิด (ถอน 500: แสดง 750 → 250 ควรเป็น 1,250 → 750) — หักยอดรายการตัวเองซ้ำ; `hasSufficientBalance` ผิดด้วย (`components/money-transfer/TransactionForm.vue` bannerInfo) | Medium | 🔧 แก้แล้ว (PR #164): รายการ completed ถอยยอดตัวเองออกก่อนคำนวณ (โอน/ถอน/ฝาก); draft + on_hold ใช้ยอดปัจจุบันเหมือนเดิม; BP ไม่มีแถบยอดนี้ — ✅ ทดสอบผ่าน 3 พ.ย. 2569 (โอน 8,800 → 8,000, ถอน 800 → 500, ฝาก 7,000 → 8,000; ถอนแก้เป็น 700 ไม่เตือน, 900 เตือน) |
| BUG-002 | MT-2 Step 8 | ปุ่ม "ยืนยันบันทึกรายการ" ไม่ disabled เมื่อมีรายการพักค้าง (`:disabled` ไม่รวม `hasOnHold`) — กดแล้ว handler บล็อก จึงไม่เสียข้อมูล แต่ขัดกับ Step 10 (`ManagerRecordingSection.vue`) | Low | 🔧 แก้แล้ว (PR #164): `:disabled` ใช้ `canCompleteStep1` เหมือน BP — ✅ ทดสอบผ่าน 3 พ.ย. 2569 (พักรายการแล้วปุ่มกดไม่ได้, สรุปเป็นสำเร็จแล้วกดได้) |
| BUG-003 | MT-2 Step 8 | Modal เปลี่ยนสถานะ: ปุ่มปิดฟอร์มชื่อ "ยกเลิก" ซ้ำกับตัวเลือกสถานะ "ยกเลิก" → ผู้ทดสอบกดผิด (ควรเปลี่ยนเป็น "ปิด") | Low (UX) | 🔧 แก้แล้ว (PR #164): ปุ่มปิดฟอร์มเป็น "ปิด" ทุกโหมด (`components/{money-transfer,bill-payment}/TransactionForm.vue` — ฟอร์มแก้ไข BP ก็มีตัวเลือกสถานะ "ยกเลิก") — MT ✅ ทดสอบผ่าน 3 พ.ย. 2569 (ฟอร์มรายการสำเร็จและรายการพัก); BP ✅ ทดสอบผ่าน 4 พ.ย. 2569 (ฟอร์มแก้ไขรายการ 2026-04-03) |
| BUG-004 | MT-2 Step 8 (อ่านโค้ด) | กด "ดำเนินการ" draft เช็คยอดในบัญชี (`bankAccount`) เสมอ — draft ถอนเงินควรเช็คเงินสด (`transferCash`) (`server/api/money-transfer/transactions/[id]/complete.post.ts`) | Medium | ✅ แก้แล้ว + ทดสอบผ่าน 17 ต.ค. 2569 (ถอน 2,000 เงินสด 1,250 → "เงินสดไม่พอ (ขาด 750)") |
| BUG-005 | MT-2 Step 6/8 | ฟอร์มปกติไม่ auto-draft (ยอดติดลบได้) แต่รายการโปรด auto-draft — กติกาไม่สอดคล้องกัน | Design | ✅ PR 1 คิว draft (PR #153) ทดสอบผ่าน MT-2 Step 6 (17 ต.ค.) + BP-2 Step 6 (19 ต.ค. 2569); ☐ PR 2 (ยืม/คืนเงินขาย) ยังไม่ทำ |
| BUG-007 | MT-2 Step 6 | กด "ดำเนินการ" draft ที่ยอดไม่พอ (การ์ดคิว + modal รายละเอียด) แล้วไม่เห็นอะไรเลย — ข้อความ error อยู่บนสุดของ section (เลื่อนพ้นจอ/ถูก modal บัง) | Medium | ✅ แก้แล้ว + ทดสอบผ่าน 17 ต.ค. 2569 (MT) — dialog "ดำเนินการไม่ได้" |
| BUG-008 | MT-2 Step 6 | UX: modal รายละเอียด draft มี 5 ปุ่มเต็มแถว; ข้อความ "โทรหา Owner ให้ฝากเงินเข้า" ไม่ควรแสดงในแอป (เป็นวิธีปฏิบัติในร้าน) | Low (UX) | ✅ แก้แล้ว + ทดสอบผ่าน 17 ต.ค. 2569 (MT): modal เหลือ ยกเลิก/ดำเนินการ + ✕, ตัดข้อความ Owner (MT + BP) |
| BUG-009 | MT-2 Step 6 | คลิกแถวในตารางแล้ว Detail modal ไม่เปิด ถ้าคลิกโดนคอลัมน์ที่ใช้ slot (ชื่อบัญชี/ค่าบริการ/สถานะ) — `TransactionTable.vue` ตัด click ของ slot cell (มีตั้งแต่ #120, กระทบทุกตารางที่ใช้ component นี้) | Medium | ✅ แก้แล้ว + ทดสอบผ่าน 17 ต.ค. 2569 (MT Manager) |
| BUG-010 | MT-2 Step 8 | ผลรวม badge ของ tab (สำเร็จ 7 + รอดำเนินการ 2 + พักรายการ 0 = 9) ไม่เท่ากับ "ทั้งหมด" 11 — รายการยกเลิกไม่มี tab (สำคัญขึ้นเพราะคิว draft ทำให้ยกเลิกบ่อย) | Low | ✅ แก้แล้ว + ทดสอบผ่าน 17 ต.ค. 2569 (MT): เพิ่ม tab "ยกเลิก" (MT + BP) |
| BUG-011 | MT-2 Step 11 | ตรวจนับเงินสดแล้วยอดไม่ตรงตั้งแต่ต้น (A 7,400 คาดหวัง 7,500) → ปุ่ม "ยืนยัน" disabled ค้าง + ช่องหมายเหตุไม่แสดง — บันทึกผลต่างไม่ได้เลย (`verificationStatus` ถูกตั้งจาก watch ที่ไม่ fire) และไม่บังคับหมายเหตุเมื่อมีผลต่าง (`components/money-transfer/CashVerificationSection.vue`) — BP ไม่มีปัญหานี้ | High | ✅ แก้แล้ว (PR #153): คำนวณสถานะจากยอดโดยตรง + บังคับหมายเหตุเมื่อมีผลต่าง (เหมือน BP) — ✅ ทดสอบผ่าน 17 ต.ค. 2569 (2026-03-08) |
| BUG-012 | BP-2 Step 6 | UX ฟอร์มรายการโปรด BP: ชื่อรายการโปรด + ชื่อลูกค้าซ้ำซ้อน, ประเภทบิลเป็น dropdown, ช่องยอดเงินเข้าใจยาก (ยอดคงที่ vs ไม่คงที่) + ค่าธรรมเนียมรายการโปรดเป็น 0 ถ้าไม่ได้ตั้งไว้ (ฟอร์มปกติคำนวณอัตโนมัติ) | Low (UX) / Medium | 🔧 แก้แล้ว (PR #153): ช่องชื่อเดียว (ใช้เป็นชื่อลูกค้า), ประเภทบิลเป็นปุ่ม, เลือก "ยอดไม่คงที่ / ยอดคงที่" พร้อมคำอธิบาย, ค่าธรรมเนียมคำนวณอัตโนมัติ (แก้เองได้), ประเภทบิลบังคับเลือก; modal รายการโปรด BP ใช้รูปแบบเดียวกับ MT (Tab #N + จำนวน, รายการ ★N, ปุ่ม "จัดการ" ด้านล่าง, ยืนยันก่อนลบ — เดิมลบทันที) — ✅ ทดสอบผ่าน 19 ต.ค. 2569 (เพิ่มรายการโปรดยอดคงที่ 300, modal, เลือกแล้วเข้าคิว; ยังไม่ได้ลองลบรายการโปรด) |
| BUG-013 | BP-2 Step 6 | ฟอร์มฝากเงิน (เจ้าของ) แสดงช่อง "ชื่อลูกค้า" — ฝากเงินไม่มีลูกค้า | Low (UX) | 🔧 แก้แล้ว (PR #153): แสดงช่องชื่อลูกค้าเฉพาะรับชำระบิล และไม่ส่งชื่อลูกค้าเมื่อเป็นฝากเงิน (`components/bill-payment/TransactionForm.vue`) — ✅ ทดสอบผ่าน 19 ต.ค. 2569 (ฝากเงินไม่มีช่อง, สลับกลับเป็นรับชำระบิลช่องกลับมา) |
| BUG-014 | BP-2 Step 9 | Modal รายการโปรดไม่มีปุ่ม ✕ ปิด (header slot แทนที่ header ของ BaseModal) + เส้นขอบ header ซ้อน 2 เส้น — MT เป็นเหมือนกัน | Low (UX) | 🔧 แก้แล้ว (PR #156): เพิ่มปุ่ม ✕ ข้างยอดเงินในบัญชี + ตัด padding/border ซ้ำ (MT + BP `ManagerRecordingSection.vue`) — ✅ ทดสอบผ่าน 19 ต.ค. 2569 (MT + BP ทุกหน้าจอของ modal) |
| BUG-015 | BP-2 Step 11 | หลังยืนยัน Step 1 (`step1_completed`) Manager ไม่เห็นฟอร์มตรวจนับเงินสด เห็นแค่ "รอ Manager ตรวจนับเงินสด" — `isStep2Active` เช็ค `step1_in_progress` + `step1CompletedAt` ซึ่งไม่มีทางจริงพร้อมกัน (มีตั้งแต่ #127); unit test ตั้ง fixture ตามบั๊กจึงไม่จับ | High | 🔧 แก้แล้ว (PR #156): เช็ค `step1_completed` และยังไม่มี `step2CompletedAt` (`components/bill-payment/CashVerificationSection.vue`) + แก้ fixture ใน test (โค้ดเดิม fail 9 test) — ✅ ทดสอบผ่าน 19 ต.ค. 2569 (Step 11) |
| BUG-016 | BP-2 Step 11 | ตอน `step1_completed` Manager เห็นฟอร์มตรวจนับ แต่ด้านล่างยังมีกล่อง "รอ Manager ตรวจนับเงินสด" ซ้ำ (MT เป็นเหมือนกัน) | Low (UX) | 🔧 แก้แล้ว (PR #156): ไม่แสดงกล่องนี้ให้ Manager/AM ตอน `step1_completed` (`pages/finance/{money-transfer,bill-payment}-service/index.vue`) — ✅ BP ทดสอบผ่าน 20 ต.ค. 2569 (2026-04-02); MT ยังไม่ได้ดู |
| BUG-017 | BP-2 Step 11 | ตารางตรวจนับ (`CashVerificationTable`, ใช้ร่วม MT/BP Manager + Auditor): ป้ายแถวรวมเทียบแค่ยอดรวม → A ขาด 100 + B เกิน 100 แสดง "ตรงกัน"; ผลต่างรายแถวเป็นตัวอักษร แต่แถวรวมเป็นป้าย (ไม่สอดคล้อง); ผลตรวจนับ BP ติดกับกล่องสถานะด้านล่าง (ไม่มีระยะห่าง) | Medium | 🔧 แก้แล้ว (PR #156): ป้ายรวม "มีผลต่าง" ถ้ามีแถวใดไม่ตรง, ผลต่างรายแถวเป็นป้าย (เขียว ตรงกัน / แดง ±X), เพิ่มระยะห่างใต้ผลตรวจนับ BP — ✅ ทดสอบผ่าน 20 ต.ค. 2569 กรณียอดตรง (ป้ายเขียว 3 แถวเหมือนกัน + ระยะห่างกล่องสถานะ); ป้ายแดง + ยอดหักล้างกัน ✅ 20 ต.ค. 2569 (2026-04-02) |
| BUG-018 | BP-2 Step 5 | UX: ฟอร์มรายการใหม่ BP เลือกประเภทบิลด้วย dropdown (2 คลิก) ไม่เหมือนฟอร์มรายการโปรดที่เป็นปุ่ม | Low (UX) | 🔧 แก้แล้ว (PR #157): ประเภทบิลเป็นปุ่ม 2×2 (สาธารณูปโภค / โทรคมนาคม / สินเชื่อ / อื่นๆ — 4 ปุ่มแถวเดียวข้อความล้นใน modal) ข้อความกึ่งกลาง + ประเภทรายการ (รับชำระบิล / ฝากเงิน) เปลี่ยนจาก radio เป็นปุ่มแบบเดียวกัน (`components/bill-payment/TransactionForm.vue`) + จำนวนเงิน/ค่าธรรมเนียมจัดกึ่งกลาง — ✅ ทดสอบผ่าน 20 ต.ค. 2569 |
| BUG-019 | BP-2 Step 8 | UX: คิวมีหลายรายการยอดเท่ากัน (11 × 100) แต่ละแถวแสดงเหมือนกัน → ไม่รู้ว่ารายการไหนคือแถวไหนในตาราง (ดำเนินการลำดับไหนก็ได้ — server เช็คยอดทีละรายการ) | Low (UX) | 🔧 แก้แล้ว (PR #157): คิวแสดง #N (เลขแถวในตาราง tab ทั้งหมด) + เวลา + ประเภทบิล เรียงจากรายการเก่าสุด (BP); MT เพิ่ม #N (มีเวลา + ชื่อบัญชีอยู่แล้ว) — ✅ BP ทดสอบผ่าน 20 ต.ค. 2569 (#1–#11 + เวลา + สาธารณูปโภค); MT รอทดสอบ |
| BUG-020 | BP-2 Step 11 | UX: ช่องกรอกยอดนับ A/B เริ่มต้นเป็น 0 จริง → ผลต่างขึ้น −1,100 / −110 และ "มีผลต่าง" ทันทีก่อนกรอก | Low (UX) | 🔧 แก้แล้ว (PR #157): ช่องว่างเริ่มต้น (placeholder 0), ผลต่าง/ป้ายรวมแสดง — จนกว่าจะกรอก, ปุ่มยืนยันต้องกรอกครบทั้ง 2 ช่อง; ล้างช่องแล้วกลับเป็นว่าง (ไม่ใช่ 0) ทั้ง Manager + Auditor BP (`CashVerificationTable.vue`, BP `CashVerificationSection.vue`) — ✅ Manager ทดสอบผ่าน 20 ต.ค. 2569; Auditor ทดสอบผ่าน 31 ต.ค. 2569 (BP-3 รอบ A) |
| BUG-021 | BP-3 Step 1 | Auditor BP ไม่เห็นฟอร์มตรวจสอบเลย — section ซ่อนด้วย `canSubmitAudit` ที่ต้องกรอกยอดนับก่อน แต่ช่องกรอกอยู่ในฟอร์มนั้นเอง (มีตั้งแต่ #134; unit test ใช้ fixture `needs_correction` จึงไม่จับ) + layout ไม่เหมือน MT | High | 🔧 แก้แล้ว (PR #159): แยก `canShowAuditForm` ออกจาก `canSubmitAudit`; จัดหน้าตาม MT (การ์ดยอดเงิน, ตัดตาราง Step 1/2, ช่องรายละเอียดช่องเดียว, ปุ่ม + ConfirmDialog, ผลตรวจสอบเป็น CollapsibleSection) — ✅ ทดสอบผ่าน 31 ต.ค. 2569 (รอบ A 2026-04-01) |
| BUG-022 | BP-3 Step 3 | UX: ช่องตัวเลขขึ้นค่า 0 จริงแทน placeholder (Bank Statement ผลต่างขึ้น −2,300 ก่อนกรอก; ล้างช่องแล้วกลับเป็น 0) — หลายหน้า | Low (UX) | 🔧 แก้แล้ว (PR #159): `BaseInput` ล้างช่องแล้วเป็นว่าง; ช่องเริ่มว่าง: Bank Statement (MT + BP), ตรวจนับ Step 2 MT, ยอดตั้งต้นกำหนดเอง, ยอด/ค่าธรรมเนียมรายการโปรด, ฟอร์มรายการ, `DailySalesModal`; ไม่เปลี่ยนตารางค่าธรรมเนียมในหน้าตั้งค่า (0 เป็นค่าจริง) — ✅ Bank Statement + ยอดตั้งต้นกำหนดเอง ผ่าน 31 ต.ค. 2569; ✅ ฟอร์มรายการ MT ผ่าน 31 ต.ค. 2569 (2026-10-18); ✅ ฟอร์มรายการ BP ช่องจำนวนเงินผ่าน (2026-04-03); ✅ ช่องค่าธรรมเนียม BP ตอนยังไม่กรอกยอด ผ่าน 2 พ.ย. 2569 (2026-04-03); ✅ ตรวจนับ Step 2 MT (ช่อง A / B ว่าง) + ช่อง Auditor นับ MT ผ่าน 14 พ.ย. 2569 (MT-3 รอบ C, 2026-03-10); ☐ `DailySalesModal`, รายการโปรด ดูงานถัดไป |
| BUG-023 | BP-3 รอบ B (อ่านโค้ด) | "ยืนยันพร้อมหมายเหตุ" อาจได้สถานะ `audited` — repository ดูแค่ `auditTransactionsWithIssues` ไม่ดู `outcome` (integration test ใช้ server จำลองจึงไม่จับ) | High | 🔧 แก้แล้ว (PR #159) — ✅ ทดสอบผ่าน 31 ต.ค. 2569 (2026-01-30) |
| BUG-024 | BP-3 รอบ B | ส่งคืนแล้วข้อความผิด: Manager เห็น "Owner ส่งคืนให้ Auditor…", Auditor เห็น "Manager แก้ไขแล้ว" ทั้งที่ยังไม่แก้ + ขึ้นคู่กับ "ยังไม่ได้ตรวจนับ"; ตอนตรวจซ้ำจริงไม่เห็นหมายเหตุเดิม | Medium | 🔧 แก้แล้ว (PR #159) — ✅ กล่องตรวจซ้ำ + หมายเหตุเดิม ผ่าน 31 ต.ค. 2569 (2026-01-30); ✅ ข้อความ Auditor ระหว่างรอ Manager + ข้อความ Manager "Auditor ส่งคืนให้แก้ไข" ผ่าน 31 ต.ค. 2569 (2026-04-03) |
| BUG-025 | BP-3 รอบ B | Progress Bar ค้างที่ Auditor (แดง) ตอน `needs_correction` ทั้งที่งานอยู่กับ Manager; กล่องสถานะติดปุ่มยืนยัน | Low (UX) | 🔧 แก้แล้ว (PR #159): BP ชี้ขั้น "บันทึก", เพิ่มระยะห่าง — ✅ Progress Bar ผ่าน 31 ต.ค. 2569 (2026-04-03); ✅ ระยะห่างกล่องสถานะผ่าน 2 พ.ย. 2569 (2026-04-02) |
| BUG-026 | BP-3 รอบ B | ปุ่ม "ยืนยันการตรวจสอบ" กดได้แม้มีผลต่าง/มีรายละเอียดปัญหา/ไม่กรอก Bank Statement → ได้ `audited` เฉย ๆ (04-02 เกิดจริง: findings "มีปัญหา" แต่สถานะ `audited`); ปุ่ม "ยืนยันพร้อมหมายเหตุ" disabled แทบไม่ต่างจาก enabled | Medium | 🔧 แก้แล้ว (PR #159): BP ปุ่มเขียวกดได้เมื่อไม่มีอะไรต้องรายงาน + บังคับ Bank Statement + ข้อความบอกให้ใช้ปุ่มหมายเหตุ; ปุ่มหมายเหตุสีเหลืองอำพันชัดเจน (MT + BP); MT ยังไม่ได้เปลี่ยนกติกาปุ่มเขียว ดูตอน MT-3 (MT-3 รอบ A + B 14 พ.ย. 2569: ปุ่มเขียวกดได้ทั้งที่ไม่กรอก Bank Statement / มีรายละเอียดปัญหา / มีรายการมีปัญหา / Manager นับขาด — Owner ให้ทำเหมือน BP; 🔧 MT แก้แล้ว PR #169: ปุ่มเขียวกดได้เมื่อกรอก Bank Statement + ยอดนับครบ และไม่มีผลต่าง / รายการมีปัญหา / รายละเอียดปัญหา, ปุ่มหมายเหตุต้องกรอก Bank Statement + ยอดนับ + รายละเอียด — ✅ ทดสอบผ่าน MT-3 รอบ C 14 พ.ย. 2569) — ✅ BP ทดสอบผ่าน 31 ต.ค. 2569 (2026-01-30) |
| BUG-027 | BP-4 รอบ A | การ์ด Step 1 ฝั่ง Owner: หัวการ์ดบอก 5 รายการ แต่ตารางแสดง 4 แถว (กรองเฉพาะรับชำระบิล ทำให้รายการฝากเงินหาย) และ "ยอดรับชำระทั้งหมด" ขึ้น 3,000 ทั้งที่การ์ดยอดเงิน 2,000 (`step1TotalAmount` รวมเงินฝาก) | Medium | 🔧 แก้แล้ว (PR #161): ตารางแสดงทุกรายการ (คอลัมน์ "ประเภท" แสดง "ฝากเงิน"), เรียงตามเวลา, แยกยอดรับชำระกับการ์ด "ฝากเงิน" (แสดงเสมอ, ไม่มียอดขึ้น "-"), เปลี่ยน "รายการล้มเหลว" เป็น "ยกเลิก" (`components/bill-payment/OwnerApprovalSection.vue`) — ✅ ตาราง 5 แถว + ยอดการ์ด + ป้าย "ยกเลิก" ผ่าน 2 พ.ย. 2569 (2026-04-01); ✅ การ์ดฝากเงิน "-" ผ่าน 2 พ.ย. 2569 (01-30); หน้าประวัติ BP ยังใช้ `step1TotalAmount` รวมเงินฝาก ดูงานคอลัมน์สรุป |
| BUG-028 | BP-4 รอบ A | ปุ่มส่งการตัดสินใจของ Owner แสดงไม่สม่ำเสมอ: อนุมัติสีแดงเข้ม, ส่งคืนสีชมพูอ่อน, ยังไม่เลือกก็ขึ้น "อนุมัติ", ปุ่มมี emoji ✅ | Low (UX) | 🔧 แก้แล้ว (PR #161): ยังไม่เลือก = สีเทา "เลือกการตัดสินใจ", อนุมัติ 2 แบบ = เขียว, ส่งคืน = แดงเข้ม, ตัด emoji (`components/shared/OwnerDecisionCard.vue`, ใช้ร่วม MT + BP) — ✅ BP ทดสอบผ่าน 2 พ.ย. 2569 (Owner พอใจ); ✅ MT ผ่าน 14 พ.ย. 2569 (MT-4 รอบ A: ยังไม่เลือก = สีเทา, อนุมัติ/หมายเหตุ = เขียว, ส่งคืน = แดง) |
| BUG-029 | BP-4 รอบ A | "ตรวจสอบโดย" แสดงอีเมลแทนชื่อ — บัญชี Firebase ไม่มีชื่อ `requireServerAuth` จึงใช้อีเมล และบันทึกลงทุก Step ของ BP; ป้าย "Bank Statement" เป็นภาษาอังกฤษ | Low (UX) | 🔧 แก้แล้ว (PR #161): server ดึงชื่อจาก `users.json` (`server/utils/serverAuth.ts`), แทนอีเมลในข้อมูลทดสอบ 8 ช่อง, การ์ด Owner BP + MT ใช้ "ยอดรายการเดินบัญชี"; ฟอร์ม Auditor MT + BP ยังใช้ "Bank Statement" — ✅ ชื่อผู้ตรวจ + ผู้อนุมัติ + คำไทยใน BP ผ่าน 2 พ.ย. 2569 (2026-04-01); ✅ MT ชื่อผู้ตรวจ "พรทิพย์ เรือนสุข" + "ยอดรายการเดินบัญชี" ผ่าน 14 พ.ย. 2569 (MT-4); ชื่อผู้อนุมัติ MT ยังเป็น "Owner" ตายตัว → BUG-052 |
| BUG-030 | BP-4 รอบ A | การ์ด Step 2 ฝั่ง Owner กางแล้วว่างเปล่าเมื่อไม่มีหมายเหตุ | Low (UX) | 🔧 แก้แล้ว (PR #161): แสดง "ไม่มีหมายเหตุ" (`components/bill-payment/OwnerApprovalSection.vue`) — ✅ ทดสอบผ่าน 2 พ.ย. 2569 (01-30) |
| BUG-031 | BP-4 รอบ B | ป้าย "อนุมัติแล้ว (มีหมายเหตุ)" ในกล่องเขียวเป็นสีเทา ไม่ตรงกับ SHARED-2 ที่กำหนดสีเขียว | Low (UX) | 🔧 แก้แล้ว (PR #161): ใช้สีเขียว (`components/bill-payment/OwnerApprovalSection.vue`) — ✅ ทดสอบผ่าน 2 พ.ย. 2569 (01-30) |
| BUG-032 | BP-4 รอบ B | วันที่แสดงหลายรูปแบบทั้งโปรแกรม: `01/04/2569`, `2026-04-01`, `1 เม.ย. 2569`, `1 เมษายน 2026`, `31/10/2569 18:16:06` และช่องเลือกวันที่ `30/01/2026` | Low (UX) | 🔧 แก้แล้ว (PR #161): ทุกจุดเป็น dd/mm/พ.ศ. ผ่าน `utils/date.ts`, ช่องเลือกวันที่ทั้ง 6 จุดใช้ `DateInput`; ปฏิทินที่เปิดขึ้นมายังเป็นของเบราว์เซอร์ (แสดงปี ค.ศ.) — ✅ BP Service + ประวัติ BP ผ่าน 2 พ.ย. 2569; ☐ หน้าประวัติ MT, หน้ายอดขาย, ช่องวันที่ในฟอร์มยอดขาย |
| BUG-033 | BP-4 รอบ C | หลัง Manager ยืนยัน Step 1 ใหม่ สถานะเป็น `step1_completed` กล่องเหตุผลที่ถูกส่งคืนจึงหายไป — ตอนตรวจนับเงินสด (Step 2) ไม่เห็นว่าต้องแก้อะไร; ระหว่าง `needs_correction` มี 2 กล่องบอกเรื่องเดียวกันบางส่วน (กล่องบนไม่บอกว่าใครส่งคืน, กล่องล่างไม่มีเหตุผล) | Medium | 🔧 แก้แล้ว (PR #161, Owner เลือกรูปแบบ 2 พ.ย. 2569): Manager เห็นกล่องเดียวด้านบน "ส่งกลับให้แก้ไข — Owner/Auditor ส่งคืน" + เหตุผล + สิ่งที่ต้องทำ; ตอนตรวจนับแสดง "ตรวจนับใหม่ — … ส่งคืน" + เหตุผล เหนือฟอร์ม Step 2 (`components/bill-payment/ManagerRecordingSection.vue`, `CashVerificationSection.vue`, `pages/finance/bill-payment-service/index.vue`, getter `getCorrectionSource`) — ✅ BP ทดสอบผ่าน 2 พ.ย. 2569 (04-03: กล่อง "ตรวจนับใหม่", กล่อง "ส่งกลับให้แก้ไข — Owner ส่งคืน", ไม่มีกล่องล่าง); ✅ MT ผ่าน (PR #168): Auditor ส่งคืน 14 พ.ย. 2569 + Owner ส่งคืน 21 พ.ย. 2569 บน 10/03 — กล่องเดียว "ส่งกลับให้แก้ไข — Auditor/Owner ส่งคืน" + "ตรวจนับใหม่ — … ส่งคืน" |
| BUG-036 | BP-4 BUG-022 | ช่องค่าธรรมเนียมในฟอร์มรายการมีขอบเข้มต่างจากช่องอื่น — `@tailwindcss/forms` ใส่ขอบให้ `<input>` ที่ซ้อนในกรอบ | Low (UX) | 🔧 แก้แล้ว (PR #161): ตัดขอบ + ring ของช่องด้านใน ใช้กรอบนอกอย่างเดียว (`components/{bill-payment,money-transfer}/TransactionForm.vue`, MT 2 ช่อง: จำนวนเงิน + ค่าบริการ) — ✅ BP ผ่าน 2 พ.ย. 2569 (Owner ยืนยัน); MT ดูตอน MT-3 / งานถัดไป |
| BUG-034 | BP-4 รอบ C | กล่องสถานะอยู่ล่างสุดของหน้า (เช่น "รอ Auditor ตรวจสอบ") ผู้ใช้ต้องเลื่อนลงมาดู; Auditor BP เห็นข้อความรอ 2 กล่องตอน Manager ยังไม่เสร็จ; MT ไม่แสดงกล่องเลยตอน `step2_completed_with_notes` และ `audited_with_issues` | Low (UX) | 🔧 แก้แล้ว (PR #161): ย้ายกล่องขึ้นเหนือส่วนของแต่ละ role ทั้ง MT + BP, ตัดกล่องซ้ำของ Auditor BP, เพิ่ม 2 สถานะใน MT — ✅ BP ผ่าน 2 พ.ย. 2569 (Manager รอ Auditor, Auditor + Owner รอ Owner / รอ Manager บนวันที่ 04-02, 04-03); ✅ MT ผ่าน 14 + 21 พ.ย. 2569: กล่องอยู่เหนือ section ทุก role (Manager รอ Auditor, Auditor รอ Owner, `audited_with_issues` รอ Owner, `needs_correction` รอแก้ไข) |
| BUG-035 | BP-4 รอบ C (อ่านโค้ด) | MT ทำงานไม่ตรง `WORKFLOWS.md` และไม่ตรง BP: (1) Owner ส่งคืนแล้วงานไป Auditor ไม่ใช่ Manager และไม่ล้าง Step 2, Manager ไม่มีกล่องเหตุผล (2) "อนุมัติพร้อมหมายเหตุ" บันทึกเป็น `approved` เสมอ (`approveByOwner`) (3) การ์ด Owner MT ยังไม่มีการปรับตาม BP: การ์ดฝากเงิน, "ยกเลิก", "ไม่มีหมายเหตุ", เรียงตามเวลา | High | ✅ ปิด — แก้แล้ว (PR #168) + ทดสอบผ่าน MT-3 / MT-4: (1) Auditor + Owner ส่งคืน → `requestCorrection` เก็บ Step 1 + รายการ, ล้าง Step 2 / ผลตรวจ / ผลอนุมัติ, เก็บ `correctionNotes` + `needsCorrectionFrom`; Manager เห็นกล่อง "ส่งกลับให้แก้ไข — Owner/Auditor ส่งคืน" + เหตุผล, แก้รายการ + ยืนยัน Step 1 ใหม่ได้, ฟอร์มตรวจนับมีกล่อง "ตรวจนับใหม่"; Auditor เห็น "รอ Manager" แล้ว "ตรวจสอบซ้ำ — หมายเหตุเดิม"; ปุ่ม "ส่งคืนแก้ไข" ต้องกรอกรายละเอียดปัญหาก่อน (เหมือน BP); progress bar กลับไปขั้น "บันทึก" (2) route อนุมัติบันทึก `approved_with_notes` ถูกอยู่แล้ว — ลบ `approveByOwner` / `completeAudit` ที่ไม่มีใครใช้ (มีบั๊กนี้) ออกจาก repository (3) การ์ด Owner: แยกยอดโอน / ถอน / ฝากเงิน, "ยกเลิก" (นับรายการ cancelled แทน Draft), "ไม่มีหมายเหตุ", เรียงตามเวลา + แก้คอลัมน์เวลาว่าง (ใช้ `datetime`), "ยอดรายการเดินบัญชีตรงกัน" — ต่างจาก BP: Auditor MT ไม่เติมช่องรายละเอียดปัญหาด้วยเหตุผลเดิมให้อัตโนมัติ (เหตุผลอยู่ในกล่อง "หมายเหตุเดิม" — Owner ขอพิจารณาภายหลัง) — ✅ ทดสอบผ่าน MT-3 (14 พ.ย.) + MT-4 (14 + 21 พ.ย. 2569): Auditor + Owner ส่งคืน → Manager, ล้าง Step 2, `approved_with_notes`, การ์ด Owner |
| BUG-037 | BP-4 (อ่านโค้ด) | Route ฝั่ง server ไม่เช็ก role และสถานะของวัน: `summaries/[date]/approve.post.ts` ของ BP เช็กแค่ login และไม่มี `server/middleware` ช่วยเช็ก; route เขียนของ MT ทั้ง 14 ตัวไม่เช็ก login เลย — เรียก API อนุมัติได้โดยไม่ใช่ Owner | High | ✅ แก้ + ทดสอบผ่านแล้ว (PR 1 #176 + PR 2 #179, 30 พ.ย. 2569) — ปิดเมื่อ PR #179 merge — แยก 2 PR: **PR 1** ✅ (PR #176, ทดสอบผ่าน 30 พ.ย. 2569 — ดู BUG-052) (fix/mt-server-auth-bug-052) ทุก route เขียนข้อมูลของ MT + BP เรียก `requireServerAuth` (เช็กล็อกอิน), store MT ใช้ `getApiFetch()`, ชื่อผู้ทำจาก token (BUG-052); **PR 2** `requireServerRole` + เช็กสถานะของวันฝั่ง server (MT + BP) — **การตัดสินใจของ Owner (21 พ.ย. 2569):** (1) สิทธิ์: งานฝั่ง Manager (รายการ, ตั้งยอด, Step 1/2) = manager, assistant_manager, owner (owner ทำแทนได้ในวันที่ manager/assistant_manager หยุดงาน); ตรวจสอบ = auditor; อนุมัติ = owner (2) สถานะของวันที่ยอมให้ทำ: รายการ = ยังไม่มีสรุป / `step1_in_progress` / `needs_correction`; Step 1 = `step1_in_progress` / `needs_correction`; Step 2 = `step1_completed`; ตรวจสอบ = `step2_completed*`; อนุมัติ = `audited*`; ไม่ตรง → 409 ข้อความไทย (3) GET ยังไม่บังคับล็อกอิน — **PR 2 (fix/server-role-day-status-bug-037):** `requireServerRole(event, FINANCE_ROLES.*)` ใน `server/utils/serverAuth.ts` (role จาก `users.json`; ไม่มี role / บัญชีปิด / ไม่อยู่ใน users.json → 403 "ไม่มีสิทธิ์ทำรายการนี้ — ต้องเป็น ..."; อ่าน users.json ไม่ได้ → 503) + `assertDayStatus` ใน `server/utils/financeGuards.ts` (409 "...ไม่ได้ — วันนี้อยู่ในสถานะ ... (ทำได้เมื่อสถานะเป็น ...)") ทุก route เขียนข้อมูล MT 14 + BP 15 เรียกก่อน `try`; **Owner ยืนยันเพิ่ม (30 พ.ย. 2569):** (4) ตั้งยอดเปิดใช้กฎเดียวกับรายการ (ยังไม่เริ่ม / กำลังบันทึก / ส่งกลับแก้ไข — ส่งกลับแก้ไขยอมให้แก้ยอดเปิดได้ เพราะ Auditor ต้องตรวจซ้ำอยู่แล้ว; หน้าจอแสดงกล่องตั้งยอดเฉพาะตอนยังไม่ตั้ง) (5) Step 1 ยอมวันที่ยังไม่มีสรุปด้วย (ยังไม่เริ่ม = กำลังบันทึก — ข้อมูลเก่ามีวันที่มีรายการแต่ไม่มีสรุป เช่น MT 25/03/2569); favorites / init เช็กแค่ role; BP `migrate-status` = owner; guard test ระบุ role + action ของแต่ละ route — ✅ ไม่มี token ยิงทั้ง 29 route → 401 (30 พ.ย. 2569, curl) — **ทดสอบ 30 พ.ย. 2569 — รอบ A MT 13/03/2569 ✅:** ตั้งยอด + โอน 500 + ถอน 200 + Step 1 = กัลญา, Step 2 = น้ำผึ้ง, พรทิพย์ส่งคืน → กัลญาแก้รายการถอน + Step 1 ใหม่ → น้ำผึ้ง Step 2 → พรทิพย์ตรวจ (`no_issues`, Statement 7,000 ตรง) → นพพลอนุมัติ (`approved`) — ไม่มี 403/409 ระหว่างใช้หน้าจอ, ชื่อ + uid ทุก Step ตรงคนกด; owner ทำงานฝั่ง Manager จากหน้าจอไม่ได้ → BUG-059 (หน้าจอ ไม่ใช่ server) — **รอทดสอบ:** **รอบ B BP 12/03/2569 ✅:** กัลญาบันทึก 2 บิล (123 + 1,234) + Step 1 → น้ำผึ้ง Step 2 (นับขาด 10) → พรทิพย์ตรวจ (มีหมายเหตุ) → นพพลส่งคืน (`correctionRequestedBy` = uid นพพล) → กัลญา Step 1 ใหม่ → น้ำผึ้ง Step 2 ใหม่ (นับตรง 1,357) → พรทิพย์ตรวจ (ผ่าน) → นพพลอนุมัติ ("ได้รับการอนุมัติโดย นพพล น้อยแก้ว · 30/11/2569 21:50") — ชื่อผู้ทำทุก Step ตรง, ไม่มี 403/409 ระหว่างใช้หน้าจอ; ใส่ยอดบิลทศนิยมไม่ได้ → BUG-060 — ☑ MT + BP ครบวง (แต่ละ Step ตาม role) ยังทำงานปกติ ✅ ☑ owner (นพพล) ทำงานฝั่ง Manager ได้ ✅ ฝั่ง server (console: nop@ เพิ่มรายการ MT 11/03 → 409 ไม่ใช่ 403 = ผ่านเช็ก role) — หน้าจอยังไม่รองรับ → BUG-059 ☑ role ผิด → 403 ข้อความไทย ✅ (console: tip@ อนุมัติ MT → "ต้องเป็น เจ้าของร้าน", tip@ เพิ่มรายการ BP → "ต้องเป็น ผู้จัดการ / ผู้ช่วยผู้จัดการ / เจ้าของร้าน"; lek@ ตรวจสอบ BP → "ต้องเป็น ผู้ตรวจสอบ", lek@ อนุมัติ MT → "ต้องเป็น เจ้าของร้าน") ☑ สถานะไม่ตรง → 409 ข้อความไทย ✅ (console nop@: อนุมัติ MT 13/03 + BP 12/03 ซ้ำ → "บันทึกการอนุมัติไม่ได้ — วันนี้อยู่ในสถานะ "อนุมัติแล้ว" …"; เพิ่มรายการ MT 11/03 → "บันทึกหรือแก้ไขรายการไม่ได้ — วันนี้อยู่ในสถานะ "รอตรวจสอบ" …"; ไม่มีไฟล์ข้อมูลเปลี่ยน) ☑ ส่งคืน (Auditor + Owner) แล้ว Manager แก้รายการ + ทำ Step 1/2 ใหม่ได้ ✅ — Auditor (MT, แก้รายการ + Step 1/2), Owner (BP, Step 1/2 ใหม่ — ไม่ได้แก้รายการ) |
| BUG-038 | BP-4 (อ่านโค้ด) | BP ไม่มี `ConfirmDialog` ก่อน Owner ส่งการตัดสินใจ แต่ MT มี — กดส่งแล้วมีผลทันที | Medium | 🔧 แก้แล้ว (PR #164): เพิ่ม `ConfirmDialog` ข้อความเดียวกับ MT ยกเว้นส่งคืนระบุ "Manager" (`components/bill-payment/OwnerApprovalSection.vue`) — ✅ ทดสอบผ่าน 4 พ.ย. 2569 (อนุมัติ / อนุมัติพร้อมหมายเหตุ / ขอให้แก้ไข ขึ้นหน้าต่างยืนยันทุกแบบ; กดยกเลิกแล้วสถานะไม่เปลี่ยน) |
| BUG-039 | BP-4 (อ่านโค้ด) | ส่วนต่าง Step 2 หน้า Owner BP คำนวณ expected − actual กลับกับ `CashVerificationTable` (actual − expected) — เงินขาด 100 จะขึ้น +100; 3 วันที่ทดสอบยอดตรงหมดจึงไม่เห็น | Medium | 🔧 แก้แล้ว (PR #164): ใช้ actual − expected ทั้งยอดบิลและค่าธรรมเนียม (`components/bill-payment/OwnerApprovalSection.vue`) — ✅ ทดสอบผ่าน 4 พ.ย. 2569 (2026-04-03 นับบิลขาด 50: Owner เห็น −50 ตรงกับตาราง Manager/Auditor) |
| BUG-040 | BP-4 (อ่านโค้ด) | ข้อความสำเร็จตอน Owner ส่งคืนเขียน "ส่งกลับให้ Auditor" แต่งานไป Manager และ section หายทันทีหลังส่ง Owner จึงไม่เห็นข้อความนี้ | Low | 🔧 แก้แล้ว (PR #164): แก้ข้อความเป็น "Manager"; Owner รู้ผลจากกล่องสถานะบนหน้า "รอแก้ไข — ส่งคืนให้ Manager แก้ไขแล้ว" ซึ่งแสดงอยู่แล้ว จึงไม่เพิ่มข้อความซ้ำ — ✅ ทดสอบผ่าน 4 พ.ย. 2569 (หน้าต่างถาม "ส่งคืนให้ Manager แก้ไข", หลังส่งป้าย "ส่งกลับแก้ไข" + กล่อง "รอแก้ไข") |
| BUG-041 | BP-1 Step 2 | ปุ่ม "ยกเลิก" กับ "ไปบันทึกรายการ →" ใน modal เพิ่มรายการติดกันและชิดซ้าย — footer ของ `BaseModal` ไม่มี flex/gap และหน้าประวัติไม่ครอบปุ่มด้วย `<div class="flex justify-end gap-2">` แบบ modal อื่น (MT + BP: `pages/finance/{money-transfer,bill-payment}-history.vue`) | Low | 🔧 แก้แล้ว (PR #166, MT + BP): ครอบปุ่มด้วย `flex justify-end gap-2` — ✅ ทดสอบผ่าน 14 พ.ย. 2569 (MT + BP: ปุ่มชิดขวามีช่องว่าง) |
| BUG-042 | BP-1 Step 2 | แค่เปิดหน้า Service (หรือเปลี่ยนวันที่ในหน้า) ก็สร้าง daily summary สถานะ `step1_in_progress` ลงไฟล์ทันที — เกิดแถว 0 รายการในหน้าประวัติและนับในการ์ด "รอดำเนินการ" (เกิด 04/11/2569 ตอนทดสอบ; MT 17-18/10/2569 น่าจะมาจากเหตุเดียวกัน) — `initDailySummary` ใน `onMounted` + `handleDateChange` ของ `pages/finance/{money-transfer,bill-payment}-service/index.vue` | Medium | ☐ เปิด — **Owner ตัดสินใจ 5 พ.ย. 2569:** สร้าง summary เมื่อเริ่มทำงานจริง (ตั้งยอดเริ่มต้น / บันทึกรายการแรก) ไม่ใช่ตอนเปิดหน้า — แก้ทั้ง MT + BP; หน้าที่เปิดวันที่ยังไม่มี summary ต้องแสดงได้โดยไม่ error (store ใช้ค่าเริ่มต้น `step1_in_progress` อยู่แล้ว); ลบแถวว่าง MT 17-18/10/2569 ถ้าไม่มีรายการ (commit `chore(data)` แยก) — 🔧 แก้แล้ว (PR #166): เลิกเรียก `initDailySummary` ตอนเปิดหน้า/เปลี่ยนวันที่ (MT + BP); server สร้าง summary ตอน `balances/opening` (MT + BP) และตอนสร้างรายการแรก (BP เพิ่ม, MT มีอยู่แล้ว); ไม่ลบข้อมูล: MT 17/10 มีรายการ, 18/10 ไม่มีรายการแต่ตั้งยอดเริ่มต้นแล้ว (1,000 กำหนดเอง) จึงถูกตามกติกาใหม่; แถว BP 04/11 ไม่มีในไฟล์  — ✅ ทดสอบผ่าน 14 พ.ย. 2569 (MT + BP: เปิดหน้า/เปลี่ยนวันที่ไม่เกิดแถว, ตั้งยอด 13/11 แล้วแถวขึ้น + การ์ด +1) |
| BUG-043 | BP-1 Step 4 | Auditor เห็นปุ่มแดง "ตรวจสอบใหม่" บนวันที่ `needs_correction` แต่หน้า Service บอก "รอ Manager ตรวจนับเงินสดใหม่" ไม่มีงานให้ทำ; การ์ด Inbox นับไม่ตรงกัน — MT นับ needs_correction ในการ์ด Auditor (ไม่นับ step1_completed ในการ์ด Manager), BP ไม่นับ (`composables/useBillPaymentHelpers.ts` getSmartActionButton, `pages/finance/money-transfer-history.vue` ~L47-60, L103) | Medium | ☐ เปิด — **Owner ตัดสินใจ 5 พ.ย. 2569: ใช้หลักของ BP เป็นมาตรฐาน และ MT + BP ต้องใช้กติกาเดียวกัน** ขอบเขตแก้ (diff หน้าประวัติ MT/BP แล้ว): (1) Auditor บน needs_correction = "ดูรายละเอียด" (outline) ทั้งคู่ — BP `useBillPaymentHelpers.ts` ~L219 ก็ต้องแก้; (2) การ์ด/ตัวกรอง MT: Manager = step1_in_progress + step1_completed + needs_correction, Auditor = step2_completed + step2_completed_with_notes; (3) ปุ่ม Manager ของ MT ขาด "ตรวจนับเงิน" (step1_completed) และ "แก้ไข" (needs_correction) — MT ตอนนี้ขึ้น "ดูรายละเอียด"; (4) ชื่อปุ่มต่างกัน: MT "ตรวจสอบ (มีหมายเหตุ)", "อนุมัติ (มีปัญหา)" ส่วน BP ไม่มีวงเล็บ — เลือกแบบเดียว; (5) คำอธิบายใต้การ์ด + ข้อความเตือนย้อนหลังให้ตรงกัน; แนะนำย้ายกติกาปุ่ม + การนับการ์ดไปไว้ที่เดียว (เช่น `utils/` หรือ composable shared) ให้สองหน้าเรียกใช้ แทนเขียนแยก; แก้ข้อความ MT-1 Step 6 ตาม — 🔧 แก้แล้ว (PR #166): กติกาย้ายไป `utils/finance-history.ts` (`HISTORY_INBOX_STATUSES`, `countInbox`, `getHistoryActionButton`) ใช้ทั้งสองหน้า, BP `getSmartActionButton` เรียกตัวนี้; (1) Auditor บน needs_correction = "ดูรายละเอียด"; (2) การ์ด/ตัวกรอง MT ตาม BP; (3) MT Manager มี "ตรวจนับเงิน"/"แก้ไข"; (4) ใช้ชื่อปุ่มแบบไม่มีวงเล็บ; (5) คำอธิบายการ์ด + ข้อความเตือนย้อนหลังใช้ของ BP, MT รวมการ์ด "รออนุมัติ" ที่ซ้ำสำหรับ Auditor เหลือใบเดียว  — ✅ ทดสอบผ่าน 14 พ.ย. 2569 (Manager: MT 2/4/0 → BP 03/04 "แก้ไข" + นับในการ์ด; Auditor: BP 03/04 "ดูรายละเอียด" การ์ด 0/0, MT การ์ด 4/0 ใบเดียว, 08-11/03 "ตรวจสอบ" ไม่มีวงเล็บ) |
| BUG-044 | BP-1 Step 5 | กล่องสถานะ needs_correction ต่างกันตาม role: Manager แดง + เหตุผล, Auditor เหลือง + หมายเหตุ, Owner ชมพู "รอแก้ไข" **ไม่แสดงเหตุผล** ทั้งที่ Owner เป็นคนส่งคืน (`pages/finance/bill-payment-service/index.vue` status banners) | Low | 🔧 แก้แล้ว (PR #166, MT + BP): กล่องสถานะ needs_correction แสดง "เหตุผล: …" จาก `correctionNotes` (Owner เห็นเหตุผลที่ตัวเองส่งคืน); สีกล่องแต่ละ role ยังต่างกันตามที่วางไว้ (กล่องของ Manager/Auditor อยู่ใน section) — MT ทดสอบตอน MT-4 (ผูกกับ BUG-035)  — ✅ BP ทดสอบผ่าน 14 พ.ย. 2569 (Owner 03/04: "เหตุผล: ทดสอบส่งคืน"); ✅ MT ผ่าน 21 พ.ย. 2569 (MT-4 รอบ C, Owner 10/03: "เหตุผล: ตรวจรายการฝากเงินใหม่") |
| BUG-045 | BP-1 Step 6 | "วันนี้" คิดจากเวลา UTC (`new Date().toISOString().split('T')[0]`) — 00:00-07:00 น. ค่าเริ่มต้นช่องวันที่เป็นเมื่อวาน และเลือกเมื่อวานไม่ขึ้นเตือนย้อนหลัง (เห็นจริง 5 พ.ย. 2569 00:27 น.: modal ขึ้น 04/11/2569); หน้าประวัติ + ค่าเริ่มต้นหน้า Service ของ MT + BP (ทั้งโปรเจกต์ใช้ 11 จุด) | Medium | 🔧 แก้แล้ว (PR #166): เพิ่ม `todayISO()` ใน `utils/date.ts` (เวลา Asia/Bangkok ทั้ง client และ server) แทนทั้ง 12 จุด (หน้าประวัติ + หน้า Service + stores + `server/api/*/balances`)  — ✅ ทดสอบช่วงกลางวัน 14 พ.ย. 2569 (ค่าเริ่มต้น 14/11/2569, ไม่ขึ้นเตือน); ช่วง 00:00-07:00 ยังไม่ได้ลองในแอป — ครอบด้วย unit test `tests/unit/utils/date.spec.ts` |
| BUG-046 | BUG-041~045 retest (14 พ.ย. 2569) | หน้าต่างตั้งยอดเริ่มต้น ตัวเลือก Carry-over เขียน "ยอดคงเหลือ ณ สิ้นวันเมื่อวาน" แต่ยอดมาจากวันล่าสุดก่อนหน้าที่ตั้งยอดไว้ (`getPreviousDayBalance`) — ตั้งยอด 13/11/2569 ได้ยอดของ 18/10 (MT 1,000) และ 02/04 (BP 1,100) โดยไม่บอกวันที่ (MT + BP) | Low | ✅ ปิด — แก้แล้ว (PR #172, MT + BP): หัวข้อ "ใช้ยอดคงเหลือยกมา (Carry-over)" + "ยอดคงเหลือ ณ สิ้นวัน dd/mm/พ.ศ." จาก `previousDayBalance.date`; ป้ายแหล่งยอด MT "จากเมื่อวาน" → "ยกยอดมา" — 21 พ.ย. 2569: MT (Manager) วันที่ 19/10/2569 → "ยอดคงเหลือ ณ สิ้นวัน 18/10/2569" 1,000 ฿ ✅; BP 04/04/2569 → "ณ สิ้นวัน 03/04/2569" 1,100 ฿ ✅ — ผ่าน MT + BP |
| BUG-047 | BUG-041~045 retest (14 พ.ย. 2569) | เปลี่ยนวันที่ในหน้า Service แล้ว URL ยังเป็น `?date=` เดิม (เห็น 13/11 แต่ URL `date=2026-11-14`) — รีเฟรชหรือแชร์ลิงก์แล้วกลับไปวันเดิม (MT + BP: `handleDateChange` ใน `pages/finance/{money-transfer,bill-payment}-service/index.vue`) | Low | ✅ ปิด — แก้แล้ว (PR #172, MT + BP): `handleDateChange` เรียก `router.replace({ query: { ...route.query, date } })` — 21 พ.ย. 2569: MT เปลี่ยน 18/10 → 17/10 แล้ว URL เปลี่ยนเป็น `date=2026-10-17` ✅; รอบแรกรีเฟรชแล้วเด้งไปหน้า login (BUG-054); หลังแก้ BUG-054 รีเฟรชแล้วอยู่ 17/10 ✅ (MT); BP 03/04 → 02/04 → รีเฟรช อยู่ 02/04 โหลด 11 รายการ ✅ — ผ่านทั้ง MT + BP |
| BUG-048 | BUG-035 (อ่านโค้ด, 14 พ.ย. 2569) | การ์ด Owner MT "ยอดรายการเดินบัญชีตรงกัน" ขึ้น ✅ เสมอ — route audit ของ MT บันทึก `bankBalanceMatches: true` ตายตัว (`// TODO`) ไม่ได้เทียบยอดที่ Auditor กรอกกับยอดปิดที่คาดไว้ (BP เทียบจริง: `auditBankStatementVsClosingMatches`) | Medium | 🔧 แก้แล้ว (PR #169) — ✅ บันทึกค่าจริงผ่าน MT-3 รอบ C (10/03: `true`), การ์ด Owner ดูตอน MT-4: ฟอร์ม Auditor ส่ง `bankBalanceMatches` (Bank Statement = ยอดปิดที่คาดไว้) และ route บันทึกค่านั้นแทน `true` — เกิดจริงในข้อมูล 08/03 + 09/03 (ไม่ได้กรอก Bank Statement แต่บันทึก `true`) จึงแก้ข้อมูลสองวันนี้เป็น `false` ให้ตรงกับที่ไม่ได้ตรวจ |
| BUG-049 | MT-3 รอบ A (14 พ.ย. 2569) | console: `[Vue warn] Extraneous non-props attributes (loading)` ตอนเปิด ConfirmDialog — `components/ConfirmDialog.vue` ไม่มี prop `loading`; รอบ B เพิ่ม `confirm-label` (MT Auditor "ยืนยันพร้อมหมายเหตุ" ใช้ชื่อผิด ต้องเป็น `confirm-text` — ปุ่มจึงขึ้น "ตกลง" แทน "ยืนยัน") (จัดการ loading เอง) แต่ส่ง `:loading` มา 6 ที่ (MT Auditor / Owner / Manager, BP Manager, `pages/admin/users.vue`, `pages/sales/daily-sales.vue`) — ปุ่มจึงไม่แสดง loading ตามสถานะจริงของการส่ง | Low | 🔧 แก้แล้ว (PR #169): ConfirmDialog มี prop `loading` (ปิดทั้ง 2 ปุ่ม + ขึ้น "กำลังประมวลผล..." ระหว่างส่ง), แก้ `confirm-label` → `confirm-text` — ✅ ไม่มี warning แล้ว (MT-3 รอบ C 14 พ.ย. 2569; ส่ง `:loading` มา 5 ที่ ไม่ใช่ 6) |
| BUG-050 | MT-3 รอบ C (14 พ.ย. 2569) | ฟอร์ม "แก้ไขรายการและเปลี่ยนสถานะ" ของ MT: กล่องยอด "ยอดเงินในบัญชี ก่อน → หลัง" แสดงผลของรายการเองเสมอ (รายการโอน 1,000: 8,934 → 7,934) แม้เลือก "พักรายการ" หรือ "ยกเลิก" ซึ่งจริง ๆ จะคืนยอด (7,934 → 8,934) — อาจทำให้เข้าใจผิด (`components/money-transfer/TransactionForm.vue` `bannerInfo`; BP ไม่มีกล่องนี้) | Low (UX) | ✅ ปิด — แก้แล้ว (PR #172, MT; BP ไม่มีกล่องนี้): สำเร็จ → พักรายการ แสดงยอดปัจจุบัน → ยอดหลังคืน (เช่น รายการโอน 1,000: 7,934 → 8,934); พัก → ยกเลิก ซ่อนกล่อง แสดง "ไม่กระทบยอด (รายการพักยังไม่นับยอด)" — 21 พ.ย. 2569 (MT 17/10/2569): สำเร็จ → พัก โอน 800 → กล่อง 8,000 → 8,800 ✅ บันทึกแล้วยอดคงเหลือ 8,800 ตรง; พัก → ยกเลิก บันทึกได้ (ข้อความ "ไม่กระทบยอด" ในฟอร์มยังไม่ได้ดูด้วยตา — มี unit test); พบ BUG-056, BUG-057 |
| BUG-051 | MT-4 รอบ A (14 พ.ย. 2569) | การ์ด Owner "ยอดรายการเดินบัญชี" ขึ้น "0 ฿" เมื่อ Auditor ไม่ได้กรอก Bank Statement (`bankStatementAmount ?? 0`) — อ่านเหมือนบัญชีมี 0 บาท (MT `components/money-transfer/OwnerApprovalSection.vue`, BP เขียนแบบเดียวกัน `auditBankStatementAmount ?? 0`) — หลัง PR #169 MT บังคับกรอกแล้ว จะเกิดกับข้อมูลเก่า / BP ที่ไม่มีค่า | Low (UX) | ✅ ปิด — แก้แล้ว (PR #172, MT + BP): ไม่มีค่า → "ไม่ได้กรอก"; 0 จริงยังแสดง "0 ฿" — ยืนยันด้วย unit test (MT + BP; ข้อมูลปัจจุบันไม่มีวันที่ไม่ได้กรอก) |
| BUG-052 | MT-4 รอบ A (14 พ.ย. 2569) | กล่อง "อนุมัติแล้ว" ของ MT ไม่บอกชื่อผู้อนุมัติ + เวลา (BP บอก) และข้อมูลบันทึก `completedBy: 'owner'`, `completedByName: 'Owner'` ตายตัว — route MT (`approve`, `complete-step2`) ยังไม่ใช้ `requireServerAuth` จึงไม่รู้ว่าใครกด (tech debt เดิมใน CLAUDE.md) | Low | ✅ ปิด — แก้แล้ว (PR #176, PR 1 ของ BUG-037, fix/mt-server-auth-bug-052) — route เขียนข้อมูล MT ทั้ง 14 ตัว + BP ที่ขาด 5 ตัว (opening, init, favorites ×3) เรียก `requireServerAuth`; ผู้บันทึกรายการ / ผู้ตั้งยอด / ผู้ทำ Step 1 / Step 2 / ผู้ตรวจ / ผู้อนุมัติ / ผู้ส่งคืน มาจาก token (ไม่เชื่อค่าใน body; แก้รายการแล้วผู้บันทึกเดิมไม่เปลี่ยน); กล่อง "อนุมัติแล้ว" MT แสดง "ได้รับการอนุมัติโดย {ชื่อ} · {เวลา}" แบบ BP (ข้อมูลเก่าที่บันทึก `'Owner'` ไว้ไม่ได้แก้) — **ทดสอบ 30 พ.ย. 2569 (MT 12/03/2569 วันใหม่ แต่ละ Step คนละบัญชี) ✅ ผ่าน:** ☑ ครบวง — ตั้งยอด (ยกมา 7,500) + บันทึก 3 รายการ + Step 1 = กัลญา (`8zjwYo…`), Step 2 = น้ำผึ้ง (`1OweeO…`), ตรวจสอบ = พรทิพย์ (`dAuL8Y…`, `no_issues`), อนุมัติ = นพพล (`Ve1ykz…`) — ชื่อ + uid ใน `public/data` ตรงคนที่กดทุก Step ✅; หลังส่งคืน น้ำผึ้งแก้รายการโอน 300 (หมายเหตุ) → `recordedBy` ยังเป็นกัลญา ✅ (หลัง Step 1 แก้รายการไม่ได้จนกว่าจะส่งคืน — ถูกต้อง) ☑ กล่อง "อนุมัติแล้ว" — "ได้รับการอนุมัติโดย นพพล น้อยแก้ว · 30/11/2569 17:47" ✅ ☑ ส่งคืนจาก Auditor → `needs_correction`, `correctionRequestedBy` = uid พรทิพย์, Step 1 + รายการยังอยู่, Step 2 ถูกล้าง ✅ (Owner ส่งคืนใช้ route เดียวกัน `requestCorrection` — ไม่ได้กดซ้ำ) ☑ BP 12/03/2569 (กัลญา): ตั้งยอดยกมา 3,300 → `openingBalanceSetBy` = uid ✅; รายการโปรด เพิ่ม → แก้ชื่อ → ลบ ✅; รายการบิล สร้าง → แก้ → ลบ ✅; console ไม่มี error ☑ ไม่มี token (curl ทุก route เขียน MT 14 + BP 15) → 401, token ปลอม → 401 "Invalid or expired token", ไฟล์ข้อมูลไม่เปลี่ยน ✅ — ยกเว้น BP `POST /transactions` → 500 (BUG-058) — ✅ ปิด |
| BUG-053 | อ่านโค้ดตอนแก้ BUG-046 (21 พ.ย. 2569) | BP: ยอด Carry-over ในหน้าต่างตั้งยอดโหลดครั้งเดียวตอน `ManagerRecordingSection` mount — เปลี่ยนวันที่โดยไม่รีเฟรชหน้า ยอด Carry-over ยังเป็นของวันเดิม (MT ไม่เป็น: `handleDateChange` โหลดใหม่ทุกครั้ง) | Low | ✅ ปิด — แก้แล้ว (PR #172): BP `handleDateChange` เรียก `fetchPreviousDayBalance` เหมือน MT — 21 พ.ย. 2569: BP (Manager) 04/04 → 03/04 → 15/03/2569 ไม่รีเฟรช → หน้าต่างตั้งยอดแสดง "ณ สิ้นวัน 30/01/2569" 3,300 ฿ (ไม่ค้าง 03/04) ✅ — ผ่าน |
| BUG-054 | ทดสอบ BUG-047 (21 พ.ย. 2569) | รีเฟรชหน้าที่ต้องล็อกอิน (เช่น `/finance/money-transfer-service?date=...`) แล้วเด้งไป `/login` ทั้งที่ล็อกอินอยู่ — `middleware/auth.ts` เช็ค `auth.currentUser` ก่อน Firebase กู้ session เสร็จ (`onAuthStateChanged` มาทีหลัง ตาม log: "Auth state changed" หลัง hydration) แล้วไม่มีการพากลับหน้าเดิม — เป็นมาก่อน PR #172 (ทุกหน้า, ทุก service) | Medium | ✅ ปิด — แก้แล้ว (PR #172): `middleware/auth.ts` รอ `auth.authStateReady()` ก่อนเช็ค `currentUser`; ถ้าไม่ได้ล็อกอินจริง ส่งไป `/login?redirect=<หน้าเดิม>` แล้วหน้า login พากลับหลังล็อกอิน (`utils/redirect.ts` `safeRedirectPath` — รับเฉพาะ path ในเว็บ) — 21 พ.ย. 2569: (1) รีเฟรชหน้า MT `?date=2026-10-17` → อยู่หน้าเดิม โหลดข้อมูล 17/10 ✅ และ Hydration mismatch หาย; BP `?date=2026-04-02` รีเฟรช → อยู่หน้าเดิม ✅; (2) ออกจากระบบ → เปิด `/finance/bill-payment-service?date=2026-04-02` → `/login?redirect=...` → ล็อกอิน → กลับ BP 02/04/2569 ✅ (หลังแก้ BUG-055) — ผ่าน; หมายเหตุ: เปิดหน้าที่ต้องล็อกอินตอนยังไม่ล็อกอินยังมีคำเตือน Hydration mismatch (server สร้างหน้าก่อนแล้ว client ส่งไป login — มีมาก่อน ไม่กระทบการใช้งาน) |
| BUG-055 | ทดสอบ BUG-054 ข้อ (2) (21 พ.ย. 2569) | กด "ออกจากระบบ" แล้วเปิดลิงก์หน้า service ตรง ๆ ยังเข้าได้ในชื่อเดิม — `components/Header.vue` เรียก `authStore.logout()` ซึ่งล้างแค่ Pinia ไม่ได้ `signOut` Firebase session จึงยังอยู่ (log: `Auth state changed: <uid>` หลังออกจากระบบ) — เป็นมาก่อน PR #172 (ก่อนหน้านี้ถูกบังด้วย BUG-054 ที่เด้งไป login ทุกครั้งที่โหลดหน้าใหม่) | High (security) | ✅ ปิด — แก้แล้ว (PR #172): Header ใช้ `useAuth().logout()` (`signOut` + ล้าง store); ออกไม่สำเร็จจะไม่เปลี่ยนหน้า — 21 พ.ย. 2569: ออกจากระบบ → console `Auth state changed: logged out` → เปิดลิงก์หน้า BP → ไปหน้า login ✅ — ผ่าน |
| BUG-056 | ทดสอบ BUG-050 (21 พ.ย. 2569) | MT หน้าต่าง "รายละเอียดรายการ" ส่วน Bank Reconciliation (ยอดก่อน → หลัง) เป็น snapshot ที่บันทึกตอนรายการสำเร็จ (`balanceImpact`) — พัก/ยกเลิกรายการที่สำเร็จก่อนหน้าแล้ว รายการอื่นยังแสดงตัวเลขเดิม (17/10: ยกเลิกโอน 800 แล้ว ถอน 300 ยังแสดงบัญชี 7,700 → 8,000 แทน 8,500 → 8,800; รายการที่ยกเลิกเองยังแสดง 8,500 → 7,700 (-800)) — ไม่สอดคล้องกับยอดปัจจุบัน (BP ไม่มีส่วนนี้) | Low (UX) | ✅ ปิด — แก้แล้ว (PR #174) — Owner เลือก (ก) + เรียงตามเวลาที่ดำเนินการ (21 พ.ย. 2569): `utils/money-transfer-balance.ts` `computeBalanceImpacts` ไล่จากยอดเริ่มต้น + รายการที่สำเร็จ เรียงตาม `completedAt` (ไม่มี → `createdAt`); ใช้ในหน้าต่างรายละเอียด (Manager) และหน้าต่างตรวจรายการ (Auditor); รายการ draft/พัก/ยกเลิก แสดง "รายการนี้ไม่นับยอด (...)"; วันที่ไม่มียอดเริ่มต้น (ข้อมูลเก่า) ใช้ snapshot เดิม; server: พัก → สำเร็จ บันทึก `completedAt` ใหม่ — 21 พ.ย. 2569 (MT 17/10/2569, Manager): ถอน 300 → บัญชี 8,500 → 8,800, เงินสด 0 → -300 ✅; ฝาก 1,000 → 7,500 → 8,500 ✅; โอน 800 (ยกเลิก) → "รายการนี้ไม่นับยอด (ยกเลิก)" ✅; ถอน 300 พัก → สำเร็จ แล้วเปิดใหม่ → เป็นรายการหลังสุด บัญชี 7,700 → 8,000, เงินสด 800 → 500 (`completedAt` ใหม่) ✅ — ผ่าน |
| BUG-057 | ทดสอบ BUG-050 (21 พ.ย. 2569) | MT 17/10/2569: โอน 800 (เงินสดเข้า 800) → ถอน 300 (จ่ายเงินสดจาก 800 นั้น) → พัก/ยกเลิกรายการโอน → "เงินสดคงเหลือ" -290 ฿ — ระบบยอมให้พัก/ยกเลิกรายการที่ทำให้เงินสด (โอน) ติดลบ โดยไม่เตือน (เทียบ: ถอนเงินต้องมีเงินสดพอ) | Low | ✅ ปิด — แก้แล้ว (PR #174) — Owner: เตือนแต่ยังทำได้ (21 พ.ย. 2569): ฟอร์มเปลี่ยนสถานะ เลือก "พักรายการ" แล้วยอดในบัญชีหรือเงินสด (โอน) หลังคืนติดลบ → กล่องสีเหลือง + "หลังพักรายการ ... จะติดลบ (-x ฿) — ยังบันทึกได้" ปุ่มบันทึกยังกดได้; พัก → ยกเลิก ไม่เตือน (ยอดคืนไปแล้วตอนพัก) — 21 พ.ย. 2569 (MT 17/10/2569, Manager): พักถอน 300 → ไม่มีคำเตือน (เงินสดเพิ่ม 520 → 810) ✅ ถูกต้อง; ถอน 300 พัก → สำเร็จ → ยอด 8,000 / เงินสด 520 ✅; โอน 800 (16:31) เลือกพักรายการ → กล่องสีเหลือง 8,000 → 8,800 + "หลังพักรายการ ยอดเงินสด (โอน)จะติดลบ (-300 ฿) — ยังบันทึกได้" ปุ่มบันทึกกดได้ ✅ — ผ่าน |
| BUG-058 | ทดสอบ BUG-052 (30 พ.ย. 2569, curl) | BP `POST /api/bill-payment/transactions` ไม่มี token → **500** "Failed to create transaction: Authentication required" แทน 401 — `requireServerAuth` อยู่ใน `try` และ `catch` ห่อทุก error เป็น 500 (`server/api/bill-payment/transactions/index.post.ts`) ผิดกฎ "เรียกก่อน `try`"; ไม่ได้เขียนข้อมูล; guard test `financeRoutesRequireAuth.spec.ts` เช็กแค่ว่ามีการเรียก ไม่เช็กตำแหน่ง | Low | ✅ ปิด — แก้แล้ว (BUG-037 PR 2, PR #179) — route BP ทุกตัวเรียก `requireServerRole` ก่อน `try` (guard test เช็กตำแหน่งแล้ว), catch ของ BP `POST /transactions` + `POST /balances/opening` ส่งต่อ statusCode — ✅ curl ไม่มี token → 401 (30 พ.ย. 2569) |
| BUG-059 | ทดสอบ BUG-037 PR 2 (30 พ.ย. 2569, MT 13/03/2569) | Owner ทำงานฝั่ง Manager จากหน้าจอไม่ได้ — server ยอมแล้ว (`FINANCE_ROLES.manager` มี owner ตามการตัดสินใจ Owner 21 พ.ย.) แต่หน้า `pages/finance/{money-transfer,bill-payment}-service/index.vue` ใช้ `hasAnyRole` ซึ่งดูแค่ primary role (`composables/usePermissions.ts`) — นพพล (primary = owner) เปิดวันใหม่เห็นแค่กล่อง "Manager กำลังบันทึกรายการ" ไม่มีกล่องตั้งยอด / ฟอร์มรายการ / Step 1-2 (MT + BP) | Medium | ☐ เปิด — ต้องตัดสินใจว่า owner เห็นส่วน Manager เมื่อไร (ทุกวัน หรือมีปุ่ม "ทำแทน Manager") แล้วแก้ทั้ง MT + BP ใน PR แยก |
| BUG-060 | ทดสอบ BUG-037 PR 2 (30 พ.ย. 2569, BP 12/03/2569) | ใส่จำนวนเงินเป็นทศนิยมไม่ได้ (เช่น ค่าไฟ 123.45) — ช่องจำนวนเงินใน `components/bill-payment/TransactionForm.vue` + `components/money-transfer/TransactionForm.vue` ตั้ง `step="1"` เบราว์เซอร์จึงแจ้ง "ค่าใกล้เคียงที่สุดคือ 123 และ 124" (server รับทศนิยมได้) — งานจริง: ธนาคารหักตามบิล 123.45 แต่เก็บเงินสดลูกค้าปัดขึ้นเป็นจำนวนเต็ม (124) | Medium | ☐ เปิด — **Owner ตัดสินใจ (30 พ.ย. 2569):** (1) BP รับยอดบิลทศนิยม — บัญชีธนาคารลดตามยอดบิลจริง (123.45), เงินสดที่เก็บ = ยอดบิลปัดขึ้นเป็นจำนวนเต็ม (124) + ค่าบริการ (2) เศษที่ปัด (0.55) อยู่ในเงินสดรับชำระบิล (ไม่แยกเป็นรายได้) — ข้อเสนอที่ยังต้องยืนยันตอนทำ: เก็บทั้งยอดบิลและเงินสดที่เก็บในรายการ (เงินสดคำนวณอัตโนมัติ ไม่ต้องพิมพ์) เพื่อให้ Step 2 / Auditor เห็นที่มาของเศษ (3) MT โอน/ถอนเป็นจำนวนเต็มเท่านั้น (คงเดิม) — แก้ BP ใน PR แยกหลัง PR #179 |
| BUG-061 | ทดสอบ PR #188 ข้อ B (7 ธ.ค. 2569, ตรวจ `public/data`) | รายการโปรด: (1) BP แก้รายการโปรดแล้วรายการย้ายไปท้ายแท็บ — หน้าจอส่ง `order = จำนวนในแท็บ + 1` ตอนแก้ด้วย (`components/bill-payment/ManagerRecordingSection.vue` `handleSaveFavorite`; MT ไม่ส่ง `order` ตอนแก้) — 04/04: "ทดสอบ 01 (แก้ไข)" ได้ `order: 4`; (2) MT + BP: เพิ่มรายการโปรด เซิร์ฟเวอร์ตั้ง `order = จำนวนในแท็บ + 1` — ถ้าเคยลบรายการในแท็บมาก่อน ลำดับซ้ำกับของเดิมได้ ("ทดสอบ 01" ได้ `order: 2` ซ้ำ "ค่าไฟน้ำทดสอบ") รายการใหม่อาจไปแทรกกลางแท็บ — มีมาตั้งแต่ PR #133 ไม่ได้เกิดจาก PR #188 | Low | ✅ ปิด — แก้แล้ว (PR #190, merge 8 ธ.ค. 2569) — Owner ตกลงแก้ใน PR แยก (7 ธ.ค. 2569): BP แก้รายการโปรดส่งเฉพาะช่องที่แก้ (ชื่อ / ประเภท / ยอดคงที่) ไม่ส่ง `tab` / `order`; MT + BP `POST /favorites` ตั้งลำดับใหม่ = ลำดับสูงสุดในแท็บ + 1 (`server/utils/favorites.ts` `nextFavoriteOrder`) — **ทดสอบ 8 ธ.ค. 2569 (Manager, ตรวจ `public/data`) ✅ ผ่าน:** ☑ BP Tab #1 (05/04/2569): เพิ่ม "ทดสอบ 03" → ★3, `order: 5` (สูงสุด 4 + 1); แก้ชื่อ ★1 เป็น "ค่าไฟน้ำทดสอบ (แก้)" → ยังเป็น ★1, `order: 2` เท่าเดิม ✅ ☑ BP ลบ ★2 "ทดสอบ 01 (แก้ไข)" แล้วเพิ่ม "ทดสอบ 04" → ท้ายแท็บ ★3, `order: 6` ✅ ☑ MT Tab #1 (17/10/2569): ลบ ★2 "ภูมิทัศน์ (บอย)" แล้วเพิ่ม "ทดสอบ MT" → ท้ายแท็บ ★5, `order: 6` (โค้ดเดิมจะได้ 5 ซ้ำ "ดวงใจ") ✅ — ผ่าน |
| BUG-062 | Codex review ของ `FINANCE_WORKFLOW_REDESIGN.md` (11 ธ.ค. 2569, อ่านโค้ด) | BP ลบรายการได้ทุกสถานะ รวมถึงรายการที่สำเร็จแล้วและกระทบยอดไปแล้ว — `server/api/bill-payment/transactions/[id].delete.ts` เช็กแค่สถานะของวัน ไม่เช็กสถานะรายการ (MT ลบได้เฉพาะ draft) — ไม่เหลือร่องรอย และ MT/BP ไม่เหมือนกัน | Medium | ☐ เปิด — **Owner ตัดสินใจ (11 ธ.ค. 2569):** MT + BP ลบได้เฉพาะ draft; รายการที่เคยสำเร็จ/เคยพัก ยกเลิกได้อย่างเดียว — แก้ในงาน `docs/REQUIREMENTS/FINANCE_WORKFLOW_REDESIGN.md` |
| BUG-006 | MT-2 Step 8 (อ่านโค้ด) | สงสัย: อยู่หน้า 2 แล้วจำนวนรายการลดจนเหลือ 1 หน้า → `currentPage` ไม่ถูก clamp → ตารางว่าง + pagination หาย | Medium | ✅ ปิด — ไม่เกิดจริง (ทดสอบ 17 ต.ค. 2569: ลบรายการหน้า 2 → กลับหน้า 1 ปกติ) |

### E2E Test Results

| Task | วันที่ | Pass | Fail | Screenshots |
|---|---|---|---|---|
| E2E-1 | | | | |
| E2E-2 | | | | |
| E2E-3 | | | | |
| E2E-4 | | | | |
| E2E-5 | | | | |

---

## Test Data Reference

### Money Transfer Test Dates

> อัปเดตจาก `public/data/*-summaries.json` เมื่อ 16 ต.ค. 2569 — สถานะจะเปลี่ยนตามการทดสอบ

| Date | Status | Transactions | ใช้ทดสอบ |
|------|--------|--------------|---------|
| 2026-03-11 | `step2_completed` | 11 (9 completed, 2 cancelled) — อัปเดต 17 ต.ค. 2569 | MT-3 (Auditor flow) — 11 รายการ (มี pagination) |
| 2026-03-10 | `step2_completed` | 10 (9 completed, 1 cancelled) | MT-3 (Auditor flow) — 10 รายการพอดี (pagination ต้องมี > 10) |
| 2026-03-09 | `step2_completed` | 5 | MT-3 (Auditor flow) |
| 2026-03-08 | `step2_completed_with_notes` | 5 — อัปเดต 17 ต.ค. 2569 (เงินสดขาด 100) | MT-3 (Auditor flow — กรณีมีหมายเหตุ) |
| 2026-03-04 | `approved` | 2 | MT-4 (Owner view approved) |
| 2026-02-27 | `approved` | 6 | MT-4 (Owner view approved) |
| — | `audited` | ไม่มีข้อมูล | MT-4 — ต้องสร้างจาก MT-3 ก่อน |
| 2026-03-12 | `approved` (30 พ.ย. 2569 — ผ่านส่งคืนจาก Auditor 1 รอบ) | 3 (2 completed: โอน 300 + ถอน 100; 1 cancelled) — ยกมา 7,500 → 7,300 | ทดสอบ BUG-052 (แต่ละ Step คนละบัญชี) |
| (วันใหม่) | ไม่มีข้อมูล | — | MT-2 (สร้างใหม่ full flow) |

### Bill Payment Test Dates

| Date | Status | Transactions | ใช้ทดสอบ |
|------|--------|--------------|---------|
| 2026-04-02 | `approved` | 11 (completed, 100 ฿ × 11) — ผ่านรอบ Owner ส่งคืน + Manager นับใหม่ + Auditor ตรวจซ้ำ — อัปเดต 2 พ.ย. 2569 (BP-4 รอบ C ผ่าน) | ดูมุมมองอนุมัติแล้ว |
| 2026-04-01 | `approved` | 5 (2 completed: บิล 2,000 + ฝาก 1,000; 3 cancelled) — อัปเดต 2 พ.ย. 2569 (BP-4 รอบ A ผ่าน) | ดูมุมมองอนุมัติแล้ว |
| 2026-01-30 | `approved_with_notes` | 1 (บิล 1,500 / ค่าธรรมเนียม 15) — เปิด 4,800 → ปิด 3,300 — อัปเดต 2 พ.ย. 2569 (BP-4 รอบ B ผ่าน) | ดูมุมมองอนุมัติพร้อมหมายเหตุ |
| 2026-01-31 | `approved` | 4 (3 completed, 1 cancelled) | BP-4 (Owner view approved) |
| 2026-01-29 | `approved` | 4 (3 completed, 1 cancelled) | BP-4 (Owner view approved) |
| 2026-04-04 | `approved` (7 ธ.ค. 2569, PR #188) — ยกมา 10,000 → ปิด 10,500 | 3 (ฝาก 2,000; บิล 1,500 / 20; บิล 500 ยกเลิก) — ผ่าน Auditor ส่งคืน + Owner ส่งคืน | ดูมุมมองอนุมัติหลังส่งคืน 2 รอบ |
| 2026-04-05 | `step1_in_progress` — ยกยอด 10,500 (`carryover`) | 0 | เริ่มวันใหม่จากยอดยกมา |
| — | `step1_completed` | ไม่มีข้อมูล | ต้องสร้างจาก flow ก่อนหน้า |
| 2026-04-03 | `needs_correction` จาก Owner (2 พ.ย. 2569) — ยกมา 1,200 | 1 (บิล 100 / 10) | BP-2 ข้อย่อยที่เหลือ (alert ก่อนตั้งยอด, กำหนดเอง, ปุ่มก่อนตั้งยอด) |

### Test Accounts

> รหัสผ่านเก็บใน Firebase Auth เท่านั้น — **ห้ามใส่รหัสผ่านในไฟล์นี้** (ลืม → reset ใน Firebase Console → Authentication)
> หน้า service แสดงส่วนของ role ตาม **primaryRole** (`public/data/users.json`) — ทดสอบแต่ละ role ต้อง login ด้วยบัญชีที่ primaryRole ตรงกัน

| Role | Email | หมายเหตุ |
|------|-------|---------|
| Manager | `lek@bigt.co.th` | primaryRole: manager |
| Auditor | `tip@bigt.co.th` | primaryRole: auditor |
| Owner | `nop@bigt.co.th` | primaryRole: owner (มีทุก role แต่เห็นเฉพาะมุมมอง Owner) |
