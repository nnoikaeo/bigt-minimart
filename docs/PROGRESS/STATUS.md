# Project Status Dashboard

**Last Updated**: Dec 8, 2026
**Updated By**: Claude Code
**Current Branch**: develop (latest merge: PR #197; main: code at release #181, Nov 30, 2026)
**Current Phase**: Testing — Service Harmonization (Manual Test → Bug Fix → E2E)
**Next Up**: production has no API server — plan in `docs/DEVELOPMENT/PRODUCTION_LAUNCH_PLAN.md` (D1–D6 decided; PR 1 merged #184, PR 2 merged #186, PR 3 merged #188, PR 4 merged #195, PR 5 merged #197 — next: PR 5 manual test on JSON (TESTING_PLAN row A–E), then PR 6: CI deploys Functions + Hosting; ⚠️ before go-live the Owner changes every staff password — they were public on the login page); BUG-059 (owner Manager-side work on the page — needs Owner decision) + BUG-060 (BP decimal bill amount — decided); SHARED-1~2 manual test; then history summary columns (MT + BP, see "Planned" below); then PR 2 — borrow/repay sales cash (spec: `docs/REQUIREMENTS/DRAFT_QUEUE_AND_CASH_LOAN.md`)

---

## Overall Progress

```
PHASE 1: Core Features
├─ Week 1: Setup + Auth                          ✅ COMPLETE (100%)
├─ Week 2: Layout + Navigation                   ✅ COMPLETE (100%)
├─ Week 3: Daily Sales CRUD                      ✅ COMPLETE (100%)
├─ Week 4: Access Control + Problem Types + Owner Approval ✅ COMPLETE (100%)
├─ Week 5: Money Transfer Service (Phase 1-8)    ✅ COMPLETE (100%)
├─ Week 6: Money Transfer Bug Fixes & Refactor   ✅ COMPLETE (100%)
├─ Week 7: Auditor/Owner Workflow (WF 2.0-2.3)   ✅ COMPLETE (100%)
├─ Week 8: UI Components & Layout Overhaul        ✅ COMPLETE (100%)
├─ Week 9: Layout Consistency & Polish            ✅ COMPLETE (100%)
├─ Week 5-6 (original plan): Dashboard + Reports ❌ NOT STARTED (0%)
├─ Week 10+: Bill Payment Service Harmonization               ✅ COMPLETE (100%)
├─ Testing: Service Harmonization Testing Plan                 🔄 IN PROGRESS (MT-1 ✅, MT-2 ✅, BP-2 ✅, BP-3 ✅, BP-4 ✅, BP-1 ✅; MT-3 ✅, MT-4 ✅; next SHARED-1~2)
└─ Overall: PHASE 1 CORE COMPLETE — Harmonization COMPLETE — Testing IN PROGRESS

Timeline Status: Money Transfer feature fully shipped ✓
```

---

## Recent Work (Weeks 5-9: Feb 26 — Mar 25, 2026)

### Week 5 (Feb 26-28): Money Transfer Service

**PRs**: #57, #58, #59, #60, #61, #62

```
✅ Money Transfer Service — Phase 1-8
   ├─ Transaction recording (deposit, withdrawal, transfer, owner_deposit)
   ├─ Balance tracking with carryover logic
   ├─ Favorite transfers system
   ├─ TransactionForm modal (unified for all types)
   ├─ ChannelSelector, PromptPayFields, BankAccountFields components
   ├─ Commission tracking (cash/transfer)
   ├─ Daily record settings page + fee config
   └─ UI Component System (design system)
       ├─ BaseButton, ActionButton, BaseBadge, BaseModal
       ├─ BaseInput, FormField, BaseSelect, BaseTextarea
       ├─ BaseAlert, ConfirmDialog, EmptyState, LoadingState
       ├─ BaseCard, BaseTable, DataTable, PaginationControl
       └─ PageWrapper, PageHeader
```

### Week 6 (Mar 4-5): Bug Fixes & Page Consolidation

**PRs**: #64, #65, #66

```
✅ Bug Fixes
   ├─ Fix carryover balance lookup and number type consistency
   └─ Merge transaction-recording & cash-counting into single index.vue
       └─ Deleted separate step pages (simpler navigation)
```

### Week 7 (Mar 9-13): Auditor/Owner Workflow

**PRs**: #67, #68, #69

```
✅ WF 2.0-2.3 Complete Workflow
   ├─ WF 2.0: History Page as entry point (money-transfer-history.vue)
   ├─ WF 2.1: Manager transaction recording + cash counting (index.vue)
   ├─ WF 2.2: Auditor review (per-txn checklist + bank balance + findings)
   ├─ WF 2.3: Owner approval (summary + decision radios)
   ├─ Shared components: BalanceSnapshot, CashVerificationTable, TransactionTable
   └─ All roles consolidated into single index.vue page
```

### Week 8 (Mar 16): UI Components & Layout Overhaul

**PRs**: #72, #73, #74, #75, #76, #77, #78, #79

```
✅ New Components
   ├─ CollapsibleSection — expandable/collapsible content sections
   ├─ WorkflowProgressBar — step indicator for workflow status
   ├─ QuickGlanceSummary — at-a-glance transaction/status summary
   └─ CompactBalanceSummary — condensed balance display

✅ Layout Improvements
   ├─ Integrated new components into money-transfer index page
   ├─ Wrapped Transaction, Cash Verification, Audit Result in CollapsibleSection
   ├─ Moved Owner Approval section up + added Status Banner
   ├─ Mobile responsive design + sticky action buttons
   └─ Compact View bugfixes (totalCommission field, balance refresh)
```

### Week 10+ (Apr 7-14): Bill Payment Service Harmonization

**PRs**: #127–#136

```
✅ Phase 3: Single-Page Architecture (PR #127)
   └─ รวม 3 หน้า BP เป็น single-page orchestrator

✅ Phase 4: Bill Payment Feature Parity (PRs #128–#133)
   ├─ Task 4.1: Opening Balance System
   ├─ Task 4.2: Transaction Status Model + Data Migration
   ├─ Task 4.3: Workflow Progress Bar + Quick Glance + Balance Cards
   ├─ Task 4.4: Filter Tabs + Pagination + Step 1 Checklist
   ├─ Task 4.5: Auto Commission (useCommission)
   └─ Task 4.6: Quick Actions + Favorites System

✅ Phase 5: Auditor + Owner Enhancements (PRs #134–#136)
   ├─ Task 5.1: Balance Snapshot + Auditor Cash Count + Bank Statement
   ├─ Task 5.2: step1_completed Status + Owner refactor (PR #135, #137)
   │     └─ OwnerApprovalSection → WorkflowStepSummaryCard ทั้ง 3 sections
   └─ Task 5.3: Cash Verification UI → shared CashVerificationTable + Notes always visible

✅ Phase 6: Testing + Migration (PRs #138, #139, #140)
   ├─ Task 6.1: Unit Tests — BP Sub-Components (PR #138)
   ├─ Task 6.2: Integration Tests — ทั้งสอง Service (PR #139)
   └─ Task 6.3: Data Migration Script + Final Review
         ├─ Migration endpoint: POST /api/admin/migrate-bill-payment-status (dry-run + apply)
         ├─ Fix outdated tests: legacy status values (success→completed, failed→cancelled)
         ├─ Fix outdated tests: route expectations (single-page architecture)
         ├─ Code Quality Review: 0 TypeScript errors, all imports verified
         └─ UX Consistency: both services share shared components + patterns
```

### Week 11 (Apr 14-21): Manual Testing — MT-1 + MT-2 Fixes

**PRs**: #142 (release → main), #143–#149

```
✅ MT-1: History Page — ผ่านทั้งหมด (PR #143, #144, #145, #146)
   ├─ Unify status labels + badge colors ระหว่าง MT / BP
   ├─ Pending Inbox card → filter รายการตาม role
   └─ แก้ column header ในตาราง

✅ MT-2 Step 1-6: Transaction Form UX (PR #147, release #148 → main)
   ├─ TransactionForm: lock type switcher, cash/transfer toggle เฉพาะ withdrawal
   ├─ Commission: บังคับ cash สำหรับ transfer/deposit, คง commission=0 (manual) ตอนแก้ไข
   ├─ Detail modal: แสดง commission เสมอ + Bank Reconciliation (before/after/delta)
   ├─ Server: เชื่อ status จาก client (ไม่ auto-draft), รองรับ "cancelled"
   └─ Workflow labels: Auditor → ตรวจสอบ, Owner → อนุมัติ

✅ MT-2 Step 7 + BP Status UX (PR #149)
   ├─ แก้ 401 error ใน BP (apiFetch plugin + summaries API)
   ├─ ลบปุ่ม ⋮ (Status Change Modal) → เปลี่ยนสถานะผ่าน Edit Modal เท่านั้น
   ├─ ช่อง "เหตุผล/หมายเหตุสถานะ" แสดงเมื่อเลือก draft/on_hold/cancelled (ไม่ required)
   └─ Workflow edit gate: แก้ไขรายการได้เฉพาะสถานะ workflow ที่อนุญาต
```

### Week 12 (Oct 16-19, 2026): Project Re-entry — Docs, Tooling, MT-2 + Draft Queue

**PRs**: #150 (docs → main), #151, #152, #153, #154, #155, #156, #157

```
✅ Documentation sync (commit 6f19509 + PR #150)
   ├─ All active .md files verified against code (Nuxt 4, 72 API routes, CI, Firebase config)
   ├─ Completed plans archived to docs/ARCHIVE/
   └─ main received docs only — PR #149 code + test data stay on develop until BP-2 passes

✅ CLAUDE.md + SessionStart hook (PR #151)
   ├─ CLAUDE.md = single source of project facts for Claude Code (replaces private memory)
   ├─ "Keeping docs in sync" rules (STATUS.md / TESTING_PLAN.md / tech docs)
   └─ .claude/hooks/session-status.mjs prints this file's header + testing progress at session start

🔄 MT-2 Step 8 manual test + design decision (PR #152, data 8b5dc73)
   ├─ Tabs / filter / badge passed; pagination not yet tested
   ├─ BUG-001~006 logged in TESTING_PLAN.md (Bug List)
   └─ Owner approved spec docs/REQUIREMENTS/DRAFT_QUEUE_AND_CASH_LOAN.md
       (draft queue for MT + BP, borrow/repay sales cash)

✅ PR 1 — Draft queue MT + BP (PR #153, squash 907c829, Oct 19)
   ├─ New transfers/withdrawals/bill payments queue as draft; "ดำเนินการ" checks balance (BUG-004/005/007)
   ├─ Draft detail modal slimmed (BUG-008), row click from any cell (BUG-009), "ยกเลิก" tab (BUG-010)
   ├─ MT cash verification with discrepancy (BUG-011)
   ├─ BP favorite form/modal redesign (BUG-012), deposit form without customer name (BUG-013)
   ├─ BP bill type "ประกัน" → "สินเชื่อ" (`loan`); fees = utility (10/20/30/40, Owner confirmed Oct 19, PR #154)
   └─ Manual: MT-2 ✅ Step 1-11, BP-2 Step 6 ✅ 8/8
   PR 2 (borrow/repay sales cash) not implemented yet

✅ BP-2 Step 7-11 + fixes (PR #154 loan fee, #155 docs, #156, Oct 19-20)
   ├─ Loan (สินเชื่อ) fees = utility 10/20/30/40 (#154)
   ├─ BUG-015 (High): BP Step 2 cash count form never rendered after Step 1 (since #127)
   ├─ BUG-014 favorites modal close button (MT + BP), BUG-016 redundant waiting banner (MT + BP)
   └─ BUG-017 CashVerificationTable: offsetting row diffs flagged, row diffs as badges

✅ BP-2 finished (PR #157, Oct 20)
   ├─ BUG-018 BP form: transaction type + bill type as button groups; amount/fee centered
   ├─ BUG-019 queue rows show #N (table row), time, bill type; oldest first (MT gets #N)
   ├─ BUG-020 cash count inputs start empty (placeholder 0); no diff until counted
   └─ BP-2 Step 1-11 ✅ (2026-04-01 matching, 2026-04-02 discrepancy) → BP-3 next

✅ BP-3 Auditor manual test + fixes (PR #159, Oct 31)
   ├─ BUG-021 Auditor form never rendered (gated on its own inputs, since #134); view now follows MT layout
   ├─ BUG-022 Number inputs start empty with placeholder (BaseInput, MT + BP, DailySalesModal)
   ├─ BUG-023 Repository ignored outcome: "ยืนยันพร้อมหมายเหตุ" now saves audited_with_issues
   ├─ BUG-024/025 Send-back messages + progress step; BUG-026 green confirm needs bank statement + nothing to report
   └─ MT changes (Step 2 count, favorites) and DailySalesModal not manually tested yet → do not release before MT-3

✅ BP-4 Owner manual test + fixes (PR #161, Nov 2)
   ├─ BUG-027 Owner Step 1 lists every transaction by time; bill payments and deposits have separate cards
   ├─ BUG-028 Decision button: grey until chosen, green to approve, red to send back (shared with MT)
   ├─ BUG-029 Records store the display name from users.json, not the email (requireServerAuth)
   ├─ BUG-032 One date format everywhere (dd/mm/พ.ศ.): utils/date.ts + DateInput; the calendar popup stays CE
   ├─ BUG-033/034 Status boxes above the role sections for every role; send-back reason stays visible while recounting
   ├─ BUG-030/031/036 "ไม่มีหมายเหตุ", green approved badge, fee + amount input border
   └─ BUG-035 (High, open): MT sends an Owner correction to the Auditor, and approve with notes saves `approved` → separate PR with MT-3/MT-4

✅ Small MT + BP bug fixes (PR #164, Nov 4)
   ├─ BUG-001 MT edit form for a completed record backs its own amount out of the balance before → after
   ├─ BUG-002 MT "ยืนยันบันทึกรายการ" disabled while records are on hold (same as BP)
   ├─ BUG-003 MT + BP form close button "ปิด" (was "ยกเลิก", same as a status option)
   ├─ BUG-038 BP Owner ConfirmDialog before every decision; BUG-039 Step 2 diffs actual − expected; BUG-040 send-back message names Manager
   └─ Manual: MT 2026-10-17 (Nov 3) + BP 2026-04-03 (Nov 4, left in needs_correction) all passed

✅ BP-1 bug fixes, MT + BP (PR #166, merged + manual test passed Nov 14)
   ├─ BUG-041 Add-record modal buttons right-aligned with a gap
   ├─ BUG-042 Daily summary is created on opening balance / first transaction, not on page view
   ├─ BUG-043 One set of history rules for MT + BP (utils/finance-history.ts), BP rules are the standard
   ├─ BUG-044 needs_correction banner shows the send-back reason (MT side checked in MT-4)
   ├─ BUG-045 todayISO() — "today" in Thai time on client and server
   └─ New from the retest: BUG-046 (carry-over label says "yesterday"), BUG-047 (URL keeps the old date) — Low, open

✅ MT send-back flow like BP + Owner card parity (PR #168, merged Nov 14 — MT-3 passed Nov 14, MT-4 passed Nov 21)
   ├─ BUG-035 Auditor/Owner send-back → Manager: requestCorrection keeps Step 1, clears Step 2 / audit / owner decision
   ├─ Manager edits + re-confirms Step 1, recount box; Auditor waiting + re-audit boxes; send-back needs issue details
   ├─ Removed unused completeAudit / approveByOwner (saved approve_with_notes as approved)
   ├─ Owner card: transfer / withdrawal / deposit totals, cancelled count, "ไม่มีหมายเหตุ", time column + sort
   └─ New: BUG-048 (MT bankBalanceMatches hard-coded true), BUG-049 (ConfirmDialog :loading warning)

✅ MT Auditor confirm rules like BP + ConfirmDialog loading (PR #169, merged Nov 21 — tested in MT-3 round C / MT-4)
   ├─ BUG-026 (MT) green "ยืนยันการตรวจสอบ" only with Bank Statement + counts and nothing to report
   ├─ BUG-048 audit route stores the real bankBalanceMatches
   ├─ BUG-049 ConfirmDialog loading prop; confirm-label → confirm-text
   └─ New from MT-3 / MT-4: BUG-050 (on-hold balance box), BUG-051 (bank statement 0 ฿), BUG-052 (MT approver name) — Low, open

✅ Small UX + auth fixes (PR #172, merged Nov 21 — manual test passed Nov 21)
   ├─ BUG-046 carry-over option names the source day (MT + BP); MT label "จากเมื่อวาน" → "ยกยอดมา"
   ├─ BUG-047 date change updates ?date= in the URL (MT + BP)
   ├─ BUG-050 MT status-change balance box: on hold shows the returned amount; cancel an on-hold record → "ไม่กระทบยอด"
   ├─ BUG-051 Owner card "ไม่ได้กรอก" when the bank statement amount is missing (MT + BP; unit tests)
   ├─ BUG-053 BP reloads the carry-over balance on date change
   ├─ BUG-054 refresh / pasted link no longer lands on /login (middleware awaits authStateReady); /login?redirect= returns to the page
   ├─ BUG-055 header logout signs out of Firebase (was clearing Pinia only — direct links still opened pages)
   └─ New: BUG-056 (MT detail before → after is a stale snapshot — Owner chose live recompute), BUG-057 (hold/cancel can make transfer cash negative — Owner chose warn-only)

✅ MT live before → after + negative-hold warning (PR #174, merged Nov 21 — manual test passed Nov 21)
   ├─ BUG-056 utils/money-transfer-balance.ts: transactionEffect + computeBalanceImpacts (opening + completed, completedAt order); Manager detail + Auditor verify modals; not-counted note for draft / on hold / cancelled
   ├─ BUG-056 status route: on_hold → completed sets a new completedAt
   └─ BUG-057 status-change form warns when holding makes bank / transfer cash negative (still saves)

🔧 Server auth on all MT write routes — BUG-037 PR 1 + BUG-052 (PR #176, merged Nov 21 — ✅ manual test passed Nov 30: MT 12/03/2569 full cycle, each step a different account; found BUG-058 (Low): BP POST /transactions without token → 500 not 401)
   ├─ requireServerAuth on all 14 MT write routes + BP opening / init / favorites (guard test: every MT/BP write route)
   ├─ BUG-052 who recorded / set opening / Step 1 / Step 2 / audited / approved / sent back comes from the token, not the body
   ├─ MT store uses getApiFetch() (utils/api-fetch.ts, shared with BP)
   └─ MT "อนุมัติแล้ว" banner shows approver name + time (same as BP)

🔧 Server role + day-status checks — BUG-037 PR 2 + BUG-058 (PR #179, merged Nov 30 — ✅ manual test passed Nov 30: MT 13/03 + BP 12/03 full cycle by role, Auditor + Owner send-back, 403 / 409 via console)
   ├─ requireServerRole(event, FINANCE_ROLES.manager|auditor|owner) on all 29 MT + BP write routes, before try (users.json roles; 403 / 503 Thai messages)
   ├─ assertDayStatus (server/utils/financeGuards.ts) — 409 Thai message when the day status does not allow the action (Owner decisions in the TESTING_PLAN BUG-037 row)
   ├─ BUG-058 BP POST /transactions + /balances/opening catch passes the status code through (401 not 500)
   └─ Found while testing: BUG-059 (owner cannot do Manager-side work from the page), BUG-060 (BP bill amount cannot have decimals)

🗄️ Repository factory + Access Control on Firestore — launch plan PR 1 (PR #184, merged Nov 30 — ✅ Owner tested locally Nov 30: login, /admin/access-control, fee settings)
   ├─ server/utils/repositories.ts: routes use getters; DATA_BACKEND=json (default) | firestore (unknown value throws)
   ├─ Firestore (firebase-admin): Access Control (users, roles, permissions, rolePermissions, sidebarMenu/main) + settings/* fee configs (new ISettingsRepository)
   ├─ MT / BP / Sales stay on JSON in both modes until PR 2–4
   ├─ Contract tests JSON + Firestore emulator (npm run test:emulator, 44 passed)
   └─ Found: client reads users/{uid} from Firestore at login → PR 5 rules cannot deny all (noted in the plan)

🗄️ Money Transfer on Firestore + atomic write routes — launch plan PR 2 (PR #186, merged Nov 30)
   ├─ MoneyTransferFirestoreRepository on firebase-admin: mtTransactions, mtSummaries/{date}, mtBalances/{date}, mtFavorites
   ├─ IMoneyTransferRepository + requestCorrection, runInTransaction; 11 MT write routes run their body in one unit
   │   (Firestore: FirestoreUnitOfWork in one transaction; JSON: one unit at a time + rollback on error)
   ├─ Shared rules in server/repositories/money-transfer-flows.ts (both repos)
   └─ Contract tests: npm run test:emulator 96 passed (Access Control 44 + MT 52)

🗄️ Bill Payment on Firestore + atomic write routes — launch plan PR 3 (PR #188, merged Dec 8 — ✅ Owner manual test on JSON Dec 7: full day 04/04/2569 by role, both send-backs, carry-over)
   ├─ IBillPaymentRepository (types/bill-payment.ts) + BillPaymentFirestoreRepository: bpTransactions, bpSummaries/{date}, bpBalances/{date}, bpFavorites
   ├─ Shared rules in server/repositories/bill-payment-flows.ts (Step 1/2, audit, owner decision, balance recalculation)
   ├─ 13 BP write routes + MT favorites POST run in runInTransaction; guard test checks it for both services
   ├─ test:emulator timeout 60 s (contended units retry with backoff); MT JSON addTransaction reads the clock once (flaky test)
   ├─ Contract tests: npm run test:emulator 148 passed (Access Control 44 + MT 52 + BP 52); built-server smoke test on the emulator
   ├─ Found BUG-061 (favorite order, Low, existed since PR #133) → fixed in PR #190 (merged Dec 8, ✅ tested Dec 8)

🗄️ Daily Sales on Firestore + /api/users on Access Control — launch plan PR 4 (PR #195, merged Dec 8)
   ├─ SalesFirestoreRepository on firebase-admin: dailySales/{id} (same shape as daily-sales.json); shared rules in sales-flows.ts
   ├─ ISalesRepository.runInTransaction; daily-sales POST / PUT / DELETE / approve run in it (guard test checks it)
   ├─ GET /api/daily-sales/:id goes through the repository (read Firestore directly before); unknown id → 404
   ├─ /api/users/* backed by Access Control (mock user-service.ts removed); admin/test-endpoint removed
   ├─ Every getter in server/utils/repositories.ts now has a Firestore implementation
   └─ Contract tests: npm run test:emulator 176 passed (+ Sales 28); built-server smoke test on JSON + emulator

🔐 Server runtime + security + seed script — launch plan PR 5 (PR #197, merged Dec 8 — manual test on JSON pending)
   ├─ Nitro preset firebase → Cloud Function nuxtServer (gen 2, asia-southeast1, Node 20); new deps firebase-functions, tsx (dev)
   ├─ Admin SDK: default credentials on Google Cloud, key only locally (firebase-admin-options.ts); runtimeConfig key removed
   ├─ Auth fails closed: 503 without Firebase Admin in production / DATA_BACKEND=firestore / Google Cloud
   ├─ Every API route requires login (GETs too); owner-only admin writes (ADMIN_ROLES); Daily Sales checks role permissions
   ├─ submittedBy / approvedBy / updatedBy from the token; sales POST always pending
   ├─ Client API calls all use getApiFetch(); removed init-users, admin/seed-firestore, /setup and the login page's account list
   ├─ firestore.rules: deny all except reading your own users/{uid}
   ├─ npm run seed:firestore (--with-test-data, --delete-test-data, --yes)
   └─ Tests: npm test 734 passed; test:emulator 185 passed (+ seed, rules); built function on Functions + Firestore + Auth emulators 24/24
   └─ Test data 04–05/04/2569 committed separately (PR #189)
```

### Week 9 (Mar 23-25): Layout Consistency & Polish

**PRs**: #80, #81, #82, #83, #84, #85

```
✅ Approved State Layout (PR #80)
   └─ All roles (Manager, Auditor, Owner) see consistent layout when approved

✅ Non-Approved States Consistency (PR #82, #83)
   ├─ Task 1: Status banners for step1_in_progress & step1_completed
   │  ├─ Auditor/Owner see blue "waiting" banner during step1
   │  └─ showStatusBanner + statusBannerContent computed fixed
   ├─ Task 2: Cash Count visibility + txnSectionBadge
   │  ├─ Owner can now see Cash Count results at step2_completed
   │  └─ txnSectionBadge shows "กำลังบันทึก" instead of false "สำเร็จ"
   └─ All 4 issues from PLAN_CONSISTENT_LAYOUT_NON_APPROVED resolved

✅ Verification & merge to main (PR #84, #85)
```

---

## Architecture Status

```
Frontend ✅
  ├─ Nuxt 4 + Vue 3 Composition API (<script setup lang="ts">)
  ├─ TypeScript (strict, @ts-nocheck on money-transfer + bill-payment stores)
  ├─ Tailwind CSS (BigT Red #EF3340)
  ├─ Pinia stores (8): auth, ui, sidebar, access-control, sales, money-transfer, bill-payment, daily-record-settings
  ├─ Design System: 15 ui/ + 4 layout/ + 8 shared/ components (auto-imported)
  └─ Composables (13): useLogger, usePermissions, useCommission, useMoneyTransferHelpers, useBillPaymentHelpers, ...

Backend ✅
  ├─ Nuxt Server API (Nitro, preset firebase → Cloud Function nuxtServer; not deployed until launch plan PR 6)
  ├─ Firebase Admin SDK (token verification on every route; fails closed outside local dev)
  ├─ Repository Pattern — DATA_BACKEND json (default) or firestore; every domain has both
  └─ Zod validation (access-control routes)

Auth & RBAC ✅
  ├─ Firebase Auth (email/password)
  ├─ 5 roles: owner, manager, assistant_manager, cashier, auditor
  ├─ Permission-gated ActionButton component + v-can directive
  ├─ middleware/auth on all finance pages
  ├─ PERMISSIONS.EDIT_FINANCE / VIEW_FINANCE
  └─ requireServerRole + assertDayStatus on every MT + BP write route (PR #176 + #179); GET routes do not require login yet

Testing ✅
  ├─ Vitest: 23 files / 334 tests (unit: shared + BP components, store, helpers; integration: MT, BP, cross-service, daily-sales)
  ├─ ⚠️ CI (PR Check) does not run tests yet
  └─ E2E (Playwright): not installed yet

Money Transfer Workflow ✅
  ├─ step1_in_progress → Manager records transactions
  ├─ step1_completed → Manager verifies cash count (Step 2)
  ├─ step2_completed → Auditor reviews (checklist + findings)
  ├─ audited → Owner approves/rejects
  ├─ approved → All roles see consistent read-only layout
  └─ needs_correction → implemented ✅

Bill Payment Workflow ✅ COMPLETE
  ├─ step1_in_progress → Manager records bill payment transactions
  ├─ step1_completed → Manager verifies cash count (Step 2) ✅
  ├─ step2_completed → Auditor reviews + bank statement ✅
  ├─ audited / audited_with_issues → Owner approves ✅
  ├─ approved / approved_with_notes → Done ✅
  └─ needs_correction → Owner can request anytime ✅
```

---

## Key Pages & Components

```
Pages (26 total — 16 functional, 10 placeholders):
  ├─ finance/money-transfer-service/index.vue  — MT orchestrator (~290 lines, 4 role sub-components)
  ├─ finance/money-transfer-history.vue        — MT history & entry point
  ├─ finance/bill-payment-service/index.vue    — BP orchestrator (~215 lines, 4 role sub-components)
  ├─ finance/bill-payment-history.vue          — BP history & entry point
  ├─ sales/daily-sales.vue                     — Daily sales CRUD
  ├─ admin/access-control.vue                  — Roles & permissions
  ├─ admin/users.vue                           — User management
  ├─ settings/daily-record-settings.vue        — Fee/config settings
  ├─ index, login, setup, user/profile, user/account-settings, settings/system-settings
  └─ Placeholders: finance/cash-flow, daily-expenses, monthly-report, sales/sales-report,
     admin/audit-log, roles, system-logs, hr/attendance, overtime, settings/others

Components (50 total):
  ├─ money-transfer/ (10)  — FLOW 2 domain components
  ├─ bill-payment/ (5)     — FLOW 3 domain components
  ├─ shared/ (8)           — WorkflowProgressBar, QuickGlanceSummary, CompactBalanceSummary,
  │                          BalanceSnapshot, CashVerificationTable, TransactionTable,
  │                          WorkflowStepSummaryCard, OwnerDecisionCard
  ├─ ui/ (15)              — Design system components
  ├─ layout/ (4)           — PageWrapper, PageHeader, EmptyState, LoadingState
  └─ root (8)              — Header, Sidebar, Breadcrumb, DailySales* (3), ConfirmDialog, CollapsibleGroup
```

---

## Key Metrics

| Metric | Value | Status |
|--------|-------|--------|
| Pages | 25 (15 functional, 10 placeholders) | ✅ |
| Components | 50 | ✅ |
| API routes | 69 | ✅ |
| PRs merged (latest) | #197 | ✅ |
| TypeScript errors (`nuxt typecheck`) | 0 | ✅ |
| Unit/Integration tests (`vitest run`) | 734 passed + 97 skipped (46 files; skipped = Firestore contract / seed / rules suites, run with `npm run test:emulator`: 185 passed) | ✅ |
| Production build (`nuxt build`) | Success | ✅ |
| Money Transfer workflow | 9/9 statuses (unified) | ✅ |
| Bill Payment workflow | Phase 1-6 Complete (27 Tasks) | ✅ |
| Service Harmonization Testing | 8/17 tasks done (MT-1~4, BP-1~4); open bugs BUG-059 (Medium, owner Manager-side UI), BUG-060 (Medium, BP decimal amount), BUG-061 ✅ closed Dec 8 (PR #190); PR 3 regression test on JSON ✅ Dec 7; PR 5 manual test on JSON ☐ pending; BUG-037 + BUG-052 + BUG-058 ✅ closed Nov 30 | 🔄 |
| Design System components | 15 ui + 4 layout + 8 shared | ✅ |
| Mobile responsive | Yes | ✅ |
| CI (PR Check / Staging / Production) | PR Check + Staging passing (Dec 8, 2026, PRs #188–#197); Production deploy passed Nov 30, 2026 (release #181, Hosting only — API not deployed, see Tech debt) | ⚠️ |

---

## Remaining / Not Started

```
🔄 Service Harmonization Testing (17 Tasks)
   ├─ Manual Test: 10 tasks (MT-1~4, BP-1~4, SHARED-1~2) 🔄 IN PROGRESS
   │     ├─ MT-1 ✅ ผ่าน
   │     ├─ MT-2 ✅ ผ่าน Step 1-11 (17 ต.ค., merged PR #153) — BUG-007~011 แก้แล้ว; BUG-001~003 แก้ + ทดสอบผ่าน (3 พ.ย., PR #164)
   │     ├─ BP-2 ✅ Step 1-11 (17-20 ต.ค.; เหลือข้อย่อยที่ไม่ได้ลอง ดู TESTING_PLAN) — BUG-018~020 (ปุ่มเลือกประเภท, #N ในคิว, ช่องตรวจนับว่าง) แก้ + ทดสอบผ่าน (PR #157); BUG-014 (modal รายการโปรดไม่มีปุ่ม ✕) + BUG-015 (ฟอร์มตรวจนับ Step 2 ไม่แสดง, High) แก้ + ทดสอบผ่าน (PR #156); BUG-016/017 (กล่องสถานะซ้ำ, ป้ายตารางตรวจนับ) แก้แล้ว (PR #156); BUG-012 ✅ ทดสอบผ่าน; BUG-013 (ฟอร์มฝากเงินมีช่องชื่อลูกค้า) ✅ แก้ + ทดสอบผ่าน; ประเภทบิล "ประกัน" → "สินเชื่อ" (`loan`) — ค่าธรรมเนียมเท่าสาธารณูปโภค (10/20/30/40, Owner ยืนยัน 19 ต.ค.)
   │     ├─ BP-3 ✅ Step 1-6 (31 ต.ค., merged PR #159) — BUG-021~026 แก้แล้ว; เหลือดูจุดย่อย ดู TESTING_PLAN
   │     ├─ BP-4 ✅ Step 1-4 (2 พ.ย., merged PR #161) — BUG-027~034, 036 แก้แล้ว; BUG-038~040 แก้ + ทดสอบผ่าน (4 พ.ย., PR #164); BUG-035 ฝั่ง MT ยังเปิด
   │     ├─ BP-1 ✅ Step 1-6 (4-5 พ.ย.) — 3 role + เทียบ MT ผ่าน; พบ BUG-041~045 (ทั้ง MT + BP) — แก้แล้ว (PR #166) + ทดสอบผ่าน 14 พ.ย.; พบ BUG-046/047 (Low)
   │     └─ MT-3, MT-4, SHARED-1~2 ☐ NOT STARTED
   ├─ Bug Fix: 2 tasks (BugFix-1, BugFix-2)              ☐ WAITING FOR MANUAL TEST
   ├─ E2E Playwright: 5 tasks (E2E-1~5)                   ☐ WAITING FOR BUG FIX
   └─ Testing Plan: docs/PROGRESS/TESTING_PLAN.md ✅ CREATED

📋 Planned — History summary columns (Owner decided 17 ต.ค. 2569; separate PR after the draft-queue PR)
   ├─ Problem: history "ยอดรวม" = Σ amount of completed transfer + withdrawal + owner_deposit,
   │   and "จำนวนรายการ" counts every row (incl. cancelled/draft/deposit) → no picture of the day
   ├─ MT history (`pages/finance/money-transfer-history.vue`): replace จำนวนรายการ/ยอดรวม with
   │   "โอนเงิน N รายการ · ยอด" and "ถอนเงิน N รายการ · ยอด" (completed only; "–" when none) + ค่าบริการ
   ├─ BP history (`pages/finance/bill-payment-history.vue`): same idea — "รับชำระบิล N รายการ · ยอด" + ค่าบริการ
   └─ Owner deposits: NOT shown on history pages — only on that day's detail page

📋 Planned — Auditor decision card (Owner asked 30 พ.ย. 2569; MT + BP together)
   ├─ Today: AuditorReviewSection ends with 3 buttons (ส่งคืนแก้ไข / ยืนยันพร้อมหมายเหตุ / ยืนยันการตรวจสอบ)
   ├─ Wanted: the same layout as the Owner decision card (OwnerDecisionCard — 3 radio cards + one submit button)
   ├─ Keep the current rules (CLAUDE.md "Auditor buttons"): no-issue option only when nothing to report; notes / send-back need issue details
   └─ Also review the Manager / Assistant Manager / Cashier sections (Step 1, Step 2, transaction actions) for the same look

📋 Planned — Workflow event history (Owner asked 30 พ.ย. 2569; MT + BP; details to decide)
   ├─ Today: a day keeps only its latest state — a new send-back overwrites correctionNotes/At/By,
   │   a redone Step 1/2 overwrites the old one, transaction edits keep only updatedAt → earlier send-backs are lost
   └─ Wanted: a per-day event log (who / when / what: Step 1, Step 2, audit, send-back + reason, approve, transaction edits)
       for reviewing problems over time — decide what to record and where to show it

❌ Dashboard & Reports (original Week 5-6 plan)
   ├─ Analytics dashboard
   ├─ Reports page / cash flow reports
   ├─ Charts & graphs
   └─ Export functionality

✅ needs_correction workflow status (implemented in BP + MT)

✅ Dead code cleanup — no `v-if="false"` blocks left in pages/components (MT index.vue split into 4 sub-components, PR #123)

⚠️ Tech debt (found Oct 16, 2026)
   ├─ Deploy workflows run `firebase-tools@latest`, so a new version can need new IAM roles: Staging failed with 403 on `serviceusage.services.get` from Oct 31, 2026 until the service account got "Service Usage Consumer" (Nov 2). Check Staging after each merge — PR Check does not cover deploys.
   ├─ GitHub warns that Node.js 20 in the workflows is deprecated
   ├─ ✅ Every API route requires login + role / permission checks (PR #197, launch plan PR 5)
   ├─ 🔴 Staff passwords were public: the login page listed every account with `password123` until PR #197, and the repo is public → Owner changes every password before go-live (go-live step 2)
   ├─ PR Check workflow doesn't run `npm test`
   ├─ Firestore migration: Access Control + Settings (PR #184) + Money Transfer (PR #186) + Bill Payment (PR #188) + Daily Sales (PR #195) done — every domain; runtime + security + seed script (PR #197); not used until DATA_BACKEND=firestore (PR 6)
   ├─ 🔴 Production has no API server (checked Nov 30, 2026 after release #181): CI deploys Hosting only
   │   (FirebaseExtended/action-hosting-deploy), and the `nuxtServer` function that firebase.json rewrites
   │   every path to does not exist — only the prerendered `/` loads; `/login`, finance pages and every `/api/*`
   │   return Google's 404. Even once deployed, repositories write to process.cwd()/public/data, which a Cloud
   │   Function cannot keep → plan: docs/DEVELOPMENT/PRODUCTION_LAUNCH_PLAN.md (Functions gen 2 + Firestore, 6 PRs)
   └─ Unused deps: vee-validate, radix-vue, @vueuse/core, dayjs, sass-embedded

Phase 2: Google Sheets integration
Phase 3: Monthly/Yearly expenses
Phase 4: HR (schedule, leave, overtime)
```

---

## Test Data Reference

See "Test Data Reference" in `docs/PROGRESS/TESTING_PLAN.md`; `public/data/*-summaries.json` is the source of truth.
