# CLAUDE.md — BigT Minimart

Project instructions for Claude Code. Loaded automatically every session.
Keep this file short: facts that live in `docs/` are **linked**, not copied.

## Where things are

| Need | Read |
|------|------|
| Current status, next task, tech debt | `docs/PROGRESS/STATUS.md` |
| Testing plan + results (MT/BP/SHARED, E2E) | `docs/PROGRESS/TESTING_PLAN.md` |
| Doc index | `docs/README.md` (completed/old docs → `docs/ARCHIVE/`, listed in `docs/ARCHIVE/README.md`) |
| Business workflows (FLOW 1–4) | `docs/REQUIREMENTS/WORKFLOWS.md` |
| API routes | `docs/TECHNICAL/API_ENDPOINTS.md` |
| Data layer | `server/repositories/README.md` |
| Git / release flow | `docs/DEVELOPMENT/GIT_WORKFLOW.md` |

## Stack (verify in package.json if in doubt)

- Nuxt 4 + Vue 3 `<script setup lang="ts">` + TypeScript strict, Pinia 3, Tailwind 3
- Firebase Auth (client) + Firebase Admin token verification (`server/utils/serverAuth.ts`)
- Data: routes get repositories from `server/utils/repositories.ts` (`getMoneyTransferRepository()` etc. — never import a repository singleton). `DATA_BACKEND=json` (default, `public/data/*.json`) or `firestore` (firebase-admin; every domain: Access Control, Settings, MT, BP, Daily Sales — launch plan `docs/DEVELOPMENT/PRODUCTION_LAUNCH_PLAN.md`). MT + BP + Daily Sales write routes that read then write run their body in `get{MoneyTransfer,BillPayment,Sales}Repository().runInTransaction(async (repo) => …)` and use only `repo` inside, with the day-status check inside the unit — keep new write routes the same (checked by `financeRoutesRequireAuth.spec.ts`; see `server/repositories/README.md`)
- Tests: Vitest (`npm test`; repository contract tests on the Firestore emulator: `npm run test:emulator`, needs Java 17; run `npm test` from PowerShell — Vitest workers fail to start from Git Bash) — CI does **not** run tests, so run them locally; CI **does** run `npm run lint` (nuxt typecheck) — run it before every push (vue-tsc alone missed an error in PR #157)
- Checks: `npm run lint` (nuxt typecheck), `npm run type-check` (vue-tsc), `npm run build`

## Finance services (Money Transfer = FLOW 2, Bill Payment = FLOW 3)

- Single-page orchestrators: `pages/finance/{money-transfer,bill-payment}-service/index.vue`
  → role sections in `components/{money-transfer,bill-payment}/` (`ManagerRecordingSection`, `CashVerificationSection`, `AuditorReviewSection`, `OwnerApprovalSection`, `TransactionForm`)
- History pages: `pages/finance/{money-transfer,bill-payment}-history.vue`
- Shared components: `components/shared/` (WorkflowProgressBar, CashVerificationTable, OwnerDecisionCard, …)
- Statuses: `types/shared-workflow.ts` — `UnifiedWorkflowStatus` (`step1_in_progress` → `step1_completed` → `step2_completed[_with_notes]` → `audited[_with_issues]` → `approved[_with_notes]`, plus `needs_correction`) and `UnifiedTransactionStatus` (`completed` / `draft` / `on_hold` / `cancelled`). Balances count `completed` only.
- Stores `stores/money-transfer.ts` and `stores/bill-payment.ts` start with `// @ts-nocheck`.
  **Check the store file before calling a method** — names differ between the two stores, e.g. MT `deleteTransaction(id)` vs BP `deleteDraftTransaction(id)`.
  Shared: `initializeStore`, `fetchTransactionsByDate`, `fetchDailySummary`, `createTransaction`, `updateTransaction`, `completeDraftTransaction`, `changeTransactionStatus`, `setOpeningBalance`, `completeStep1(date)`, `completeStep2(date, data)`, `submitAudit(date, data)`, `submitOwnerApproval(date, data)` (no `completeAudit` / `rejectAudit`).
- **Keep MT and BP consistent (Owner rule, 2 Nov 2026):** when a change to one service applies to the other, make it in both in the same PR. If it cannot be done or tested yet, log it in the TESTING_PLAN Bug List and say so.
- Send-back (`needs_correction`, from Auditor or Owner) always returns the day to **Manager** in both services: keeps Step 1 + transactions, clears Step 2 / audit / owner decision, stores `correctionNotes` + `needsCorrectionFrom`. Store getter `getCorrectionSource` → `'Owner'` / `'Auditor'`. MT: repo `requestCorrection` (`server/repositories/money-transfer-flows.ts`); BP: repo `submitAudit` / `submitOwnerApproval`
- Auditor buttons (MT + BP): "ยืนยันการตรวจสอบ" only when Bank Statement + both counts are filled and nothing to report (no difference, no flagged transaction, no issue details); otherwise "ยืนยันพร้อมหมายเหตุ" (needs issue details); "ส่งคืนแก้ไข" needs issue details
- Status banners: page-level, above the role sections, for every role (`pages/finance/{money-transfer,bill-payment}-service/index.vue`) — do not add a second "waiting" box inside a section. Exception, `needs_correction`: the page banner is hidden for Manager and Auditor, who see the reason box in their own section (Owner keeps the page banner with "เหตุผล: …")
- MT balance rules (what each type does to bank / transfer cash / fees) live in `utils/money-transfer-balance.ts` (`transactionEffect`); the "before → after" in the MT detail and Auditor verify modals is recomputed with `computeBalanceImpacts` (opening balance + completed transactions in `completedAt` order), not read from the stored `balanceImpact` snapshot. The server routes still repeat the rules — change both together
- Server auth: every MT + BP write route calls `requireServerRole(event, FINANCE_ROLES.manager|auditor|owner)` (`server/utils/serverAuth.ts`: login + roles from `users.json`, 401 / 403) first, before its `try`, and routes that change a day call `assertDayStatus(action, summary.workflowStatus)` (`server/utils/financeGuards.ts`, 409 Thai message) — roles and allowed day statuses are the Owner decisions in the TESTING_PLAN BUG-037 row; guard test `tests/unit/server/financeRoutesRequireAuth.spec.ts` lists the expected role + action per route. Who did each step comes from the token (`authUser.uid` / `authUser.name`), never the request body.
- **Every API route requires login** (launch plan PR 5): first line of the handler, before `try` — GETs `await requireServerAuth(event)`; owner-only admin writes (users, roles, role permissions, sidebar, fee settings) `requireServerRole(event, ADMIN_ROLES)`; Daily Sales writes `requireServerPermission(event, PERMISSIONS.…)` (role permissions from Access Control). The guard test checks every file under `server/api` — add new routes to it. Auth fails closed: without Firebase Admin → 503, except local dev on JSON. Every client API call uses `getApiFetch()` (`utils/api-fetch.ts`, adds the Firebase ID token via `plugins/apiFetch.client.ts`), never bare `$fetch`.
- Server runtime: Nitro preset `firebase` → Cloud Function `nuxtServer` (gen 2, `asia-southeast1`); Admin SDK credentials in `server/utils/firebase-admin-options.ts`. Seed Firestore with `npm run seed:firestore` (see `docs/TECHNICAL/FIREBASE.md`)

## Coding conventions

- Design system components are auto-imported (`ui/*`, `layout/`, `shared/` without prefix; domain folders with path prefix, e.g. `<MoneyTransferAuditorReviewSection>`)
- RBAC: `<ActionButton :permission="PERMISSIONS.EDIT_FINANCE">`, or `const { can } = usePermissions()`; permissions in `types/permissions.ts`
- Icons: `@heroicons/vue/24/outline` — never emoji on action buttons
- Logging: `const logger = useLogger('ComponentName')` → `logger.log` / `logger.error`
- Async: try/catch, set `errorMessage.value = err.message`
- Destructive actions: `ConfirmDialog` (props `confirm-text`, `cancel-text`, `variant`, `:loading` for the parent's async state)
- Date pickers: `<DateInput v-model>` (`components/ui/form/DateInput.vue`), in the `#actions` slot of `PageWrapper` on service pages — not a raw `<input type="date">`, which shows the browser's format
- Date display: always dd/mm/พ.ศ. via `formatThaiDate` / `formatThaiDateTime` (`utils/date.ts`); stored values stay ISO
- TS pitfalls: `split('T')[0]` is `string | undefined` (use `?? ''`); v-for index is `string | number` (use `Number(idx) + 1`); type literal unions with `''` explicitly (`ref<'a' | 'b' | ''>('')`); remove unused computeds; `new Map(arr.map(x => [k, v]))` infers `Map<any, any>`-ish types that fail arithmetic in nuxt typecheck — write `new Map<string, number>(...)`

## Keeping docs in sync (required)

Do these as part of the task, not as a follow-up:

1. **After a PR is merged** → update `docs/PROGRESS/STATUS.md` (header "Last Updated / latest merge / Next Up", Recent Work, Key Metrics).
2. **After a manual-test task or step is verified** → tick its checkboxes in `docs/PROGRESS/TESTING_PLAN.md` and fill the results table (date, result, bugs, PRs).
3. **When changing API routes, env vars, dependencies, stores, or CI** → update the matching doc (`API_ENDPOINTS.md`, `FIREBASE.md`, `TECHNOLOGY_STACK.md`, `STATE_MANAGEMENT_ARCHITECTURE.md`, `CI_CD.md`).
4. **When a plan/doc is finished or superseded** → move it to `docs/ARCHIVE/` with `git mv` and add a row to `docs/ARCHIVE/README.md`.
5. **When a fact in this file becomes wrong** → fix this file in the same PR.
6. Never put project facts in Claude's private memory — put them here or in `docs/`.

## Git

- Work on branches from `develop`; PR → `develop` (squash merge); release = PR `develop` → `main` titled `release: ...` (auto-deploys production)
- `public/data/*.json` changes during manual testing — commit them separately (`chore(data): ...`), never mix with code
- Do not merge code to `main` that has not passed its manual test in TESTING_PLAN.md
- After merging, check Deploy to Staging too (`gh run list`) — PR Check does not cover deploys; see `docs/DEVELOPMENT/CI_CD.md`
