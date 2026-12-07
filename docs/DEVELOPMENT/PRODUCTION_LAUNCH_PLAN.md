# Production Launch Plan — API server + Firestore

**Status**: 🔄 In progress — D1–D6 decided (Owner, Nov 30, 2026). PR 1 merged (#184); PR 2 merged (#186); PR 3 merged (#188); PR 4 merged (#195); PR 5 merged (#197); next: PR 6.
**Created**: Nov 30, 2026, after release #181
**Related**: [DEPLOYMENT.md](./DEPLOYMENT.md) · [CI_CD.md](./CI_CD.md) · [FIREBASE.md](../TECHNICAL/FIREBASE.md) · [server/repositories/README.md](../../server/repositories/README.md)

---

## 1. Problem (checked Nov 30, 2026)

Production (`bigt-minimart.web.app`) only serves the prerendered `/`.

- `/login`, every finance page and every `/api/*` route return Google's 404.
- Two reasons stop the app from working there:

| # | Cause | Where |
|---|-------|-------|
| 1 | **No server is deployed.** `firebase.json` rewrites every path to the Cloud Function `nuxtServer`, but CI uses `FirebaseExtended/action-hosting-deploy`, which deploys Hosting only. The build also uses Nitro preset `node-server`, whose output is not a Cloud Function. | `.github/workflows/deploy-*.yml`, `nuxt.config.ts` (`nitro.preset`) |
| 2 | **Data cannot persist on a server.** Every repository reads and writes `public/data/*.json` with `fs`. A Cloud Function's disk is read-only apart from a temporary `/tmp`, which is lost when the instance stops, and several instances do not share it. | `server/repositories/*-json.repository.ts`, `server/api/settings/*`, `server/api/admin/*` |

Two more problems become real once the server runs on the internet:

| # | Risk | Where |
|---|------|-------|
| 3 | **Auth fails open.** If Firebase Admin cannot load, `requireServerAuth` falls back to the dev bypass: no token check and no role check. `firebase-admin.ts` only reads `firebase-service-account.json` from the project root, and that file is not deployed. | `server/utils/firebase-admin.ts`, `server/utils/serverAuth.ts` |
| 4 | **GET routes need no login.** Anyone with the URL could read daily finance data. | all `*.get.ts` under `server/api/` |

## 2. What exists today

- **Firebase project `bigt-minimart`**
  - Firestore is enabled in `asia-southeast1`. That region is Singapore; Bangkok is `asia-southeast3`.
  - Firestore is unused, and `firestore.rules` is a generic owner-only rule.
- **Firestore repositories**
  - `money-transfer-firestore.repository.ts` and `sales-firestore.repository.ts` exist but are not wired in.
  - They use the client SDK (`firebase/firestore`), not `firebase-admin`.
  - The MT one is behind the JSON repo: no `requestCorrection`, and nothing for the draft-queue, audit or approval changes since PR #153.
  - Bill Payment and Access Control have no Firestore repository.
- **API routes** import JSON repository singletons directly:
  - Bill Payment: 22 imports
  - Money Transfer: 21 imports
  - Access Control: 11 imports
  - Daily Sales: 5 imports
- **Routes that touch files directly**
  - `settings/*-fees.*` and `admin/*` use `fs` themselves.
  - `users/*` and `sidebar` use mock data in `server/utils/user-service.ts`.
- **Data in `public/data`**
  - MT, BP and daily sales: mostly manual-test data.
  - Real configuration: `users.json` (5 staff + roles), roles, permissions, role-permissions, sidebar menu and the two fee configs.

## 3. Owner decisions (Nov 30, 2026)

| # | Question | Decision |
|---|----------|----------------|
| D1 ✅ | Where does the server run? | **Cloud Functions (2nd gen), Nitro preset `firebase`, function `nuxtServer`.** This keeps the current `firebase.json` rewrite and Hosting setup. Firebase App Hosting is the alternative, but it changes the whole deploy path. |
| D2 ✅ | Billing | Functions need the **Blaze** (pay-as-you-go) plan. Usage for 5 staff should stay inside the free tier. Set a budget alert, e.g. 100 ฿ per month. |
| D3 ✅ | Region | Function in `asia-southeast1`, the same region as the existing Firestore. Firestore's region cannot be changed. |
| D4 ✅ | Staging | **No staging project for now.** Test locally on the Firebase Emulator Suite (built function + Firestore). For the first launch, production itself is the test environment, since nobody uses it yet. After go-live, every release goes straight to real data, so reconsider a separate `bigt-minimart-staging` project once releases become frequent. The project ID comes from config, so adding staging later is cheap. The current Hosting `staging` channel must stop deploying: once a function exists, preview channels rewrite to the *live* function and would write production data. |
| D5 ✅ | Starting data on production | **Start clean.** Import only the configuration (users + roles, permissions, sidebar, fee configs). MT / BP / sales test data is used for the pre-launch test on production, then deleted. Real days start on the go-live date with an opening balance. |
| D6 ✅ | GET routes | **Require login (and role where it matters) on every finance GET before go-live.** |

## 4. Plan (one PR each, in order; JSON stays the default until PR 6)

### PR 1 — Repository factory + Access Control on Firestore — ✅ merged #184 (Nov 30, 2026)
- Add `server/utils/repositories.ts`. It picks JSON or Firestore by `DATA_BACKEND`: `json` by default, `firestore` on deployed environments.
- Routes call `getMoneyTransferRepository()` and the other getters instead of importing singletons. This is a mechanical change with no behaviour change.
- Firestore repos use **`firebase-admin`** (`adminDb`). The server is trusted, and security rules do not apply to the Admin SDK.
- Access Control on Firestore covers:
  - `users`, `roles`, `permissions`, `rolePermissions`, `sidebarMenu`
  - `settings/moneyTransferFees` and `settings/billPaymentFees`; the `settings/*` routes move behind a repository
- `serverAuth` reads users through the factory.
- **Tests:**
  - shared contract tests run against both JSON and Firestore
  - Firestore runs on the emulator (`firebase emulators:exec`), which needs Java
  - the existing 535 tests still pass

**As built** (details in `server/repositories/README.md`):
- Getters: `getAccessControlRepository`, `getSettingsRepository`, `getMoneyTransferRepository`, `getBillPaymentRepository`, `getSalesRepository`. With `DATA_BACKEND=firestore`, MT / BP / Sales still return the JSON repos and log a warning once, until PR 2–4. An unknown `DATA_BACKEND` throws.
- Settings: new `ISettingsRepository` (JSON + Firestore). The four `settings/*-fees` routes use it, and the defaults moved to `settings.repository.ts`.
- Sidebar menu: one document, `sidebarMenu/main` = `{ menu }`. This keeps group and page order, and an update is one transaction.
- `roles`, `permissions` and `users` keep the JSON order with a hidden `sortOrder` field. `seedAccessControl(db, data)` writes the JSON content into Firestore, and the PR 5 seed script can reuse it.
- `getSidebarMenu` and `updatePageRequiredRoles` were added to `IAccessControlRepository`.
- The Access Control JSON repo now imports `firebase-admin` lazily, so routes that load the factory work without a service account.
- Contract tests: `tests/unit/server/accessControlRepository.contract.spec.ts`. `npm test` runs the JSON half. `npm run test:emulator` runs both halves (22 + 22). `tests/unit/server/repositoryFactory.spec.ts` covers the getters.

### PR 2 — Money Transfer on Firestore — ✅ merged #186 (Nov 30, 2026)
- Rewrite `money-transfer-firestore.repository.ts` on `firebase-admin` to match today's JSON repository.
  - It covers the draft queue, Step 1 / 2, audit, approval and `requestCorrection` (`FieldValue.delete()` for the cleared fields).
  - Add the missing methods to `IMoneyTransferRepository`.
- Collections: `mtTransactions`, `mtSummaries/{date}`, `mtBalances/{date}`, `mtFavorites`.
- Wrap the summary and balance updates that read then write in Firestore **transactions**. The JSON repo is safe today only because one process handles all requests.

**As built** (details in `server/repositories/README.md` → "Units of work"):
- `IMoneyTransferRepository` gains `requestCorrection` and `runInTransaction(fn)`.
- The 11 MT write routes that read then write (transactions ×5, opening balance, summaries init / step 1 / step 2 / audit / approve) run their body in `runInTransaction` and use only `repo` inside. The day-status check is inside the unit too. Favorites routes are single calls and are already atomic.
- Firestore: `FirestoreUnitOfWork` keeps writes until the end of the callback, because Firestore transactions need all reads before writes and the routes read again after writing. Firestore retries the callback on conflict.
- JSON: `runInTransaction` runs units one at a time and, on error, puts the data back and re-saves the files. JSON is now safe against two requests at once as well.
- Cleared fields: an update replaces the whole document (data normalised like `JSON.stringify`), so `undefined` removes the field. `FieldValue.delete()` is not needed.
- Shared rules moved to `money-transfer-flows.ts`, used by both repos. `seedMoneyTransfer(db, data)` is there for the PR 5 seed script.
- Queries use one field each (no composite indexes); sorting is in memory.
- Tests: `moneyTransferRepository.contract.spec.ts` (26 cases × JSON + Firestore). It includes rollback, reads after writes in one unit, 5 concurrent read-then-write units with no lost update, and a round trip of the real `public/data` files. Smoke test of the built server on the emulator seeded with `public/data`: GET summaries / transactions / balances / previous return the same data as JSON, and POST without a token returns 401.

### PR 3 — Bill Payment on Firestore — ✅ merged #188 (Dec 7, 2026)
- Add `IBillPaymentRepository` from the JSON class and implement it on Firestore, with the same collection shape and transaction rules as MT.

**As built** (details in `server/repositories/README.md` → "Units of work"):
- `IBillPaymentRepository` (`types/bill-payment.ts`) covers every public method of the JSON class, plus `runInTransaction`. Audit and approval input are typed (`BillPaymentAuditInput`, `BillPaymentApprovalInput`) instead of `any`.
- Collections: `bpTransactions/{id}`, `bpSummaries/{date}`, `bpBalances/{date}`, `bpFavorites/{id}`, same document shape as the JSON files. `getBillPaymentRepository()` returns `BillPaymentFirestoreRepository` when `DATA_BACKEND=firestore`; only Daily Sales still warns.
- Shared rules moved to `bill-payment-flows.ts`: Step 1 / 2, audit, owner decision (send-back clears the same fields as before) and the balance recalculation. BP keeps its own behaviour where it differs from MT:
  - adding / updating / deleting a transaction recalculates the day's balance, in the same unit
  - `createDailySummary` returns the existing day instead of throwing
  - `updateDailySummary` keeps `createdAt`
  - no transaction validation in the repository (zod in the routes)
- `seedBillPayment(db, data)` is there for the PR 5 seed script. Firestore lists transactions in `timestamp` order, which is the JSON file order of the real data.
- 13 BP write routes run their body in `runInTransaction`, with the day-status check inside the unit: transactions ×5, opening balance, summaries init / step 1 / step 2 / audit / approve, favorites POST and `migrate-status`. Favorites PUT / DELETE are single calls. Request parsing stays before the unit.
- MT favorites POST also reads (count in the tab), then writes, so it now uses `runInTransaction` too (keep MT and BP consistent).
- `financeRoutesRequireAuth.spec.ts` now also checks that every read-then-write route of both services uses `runInTransaction`, with `assertDayStatus` after it.
- Tests: `billPaymentRepository.contract.spec.ts` (26 cases × JSON + Firestore). It covers balance recalculation, both send-backs, rollback, reads after writes in one unit, 5 concurrent units with no lost update, and a round trip of the real `public/data` files.
- `test:emulator` timeout raised to 60 s. On the emulator, the concurrent-unit tests (MT from PR 2 and BP) sometimes passed 5 s, because Firestore retries contended transactions with backoff. A timed-out test then kept writing into the next test.
- MT JSON `addTransaction` now reads the clock once, so `createdAt === updatedAt`. This was a flaky PR 2 assertion.
- Smoke test of the built server on the emulator, seeded with `public/data`: GET summaries / transactions / balances / previous / favorites return the same data as JSON, and POST without a token returns 401.

### PR 4 — Daily Sales + users/sidebar on Firestore; clean up — ✅ merged #195 (Dec 8, 2026)
- Move `sales-firestore.repository.ts` to `firebase-admin`.
- Back `users/*` and `sidebar` with Access Control instead of mock data.
- Remove `admin/test-endpoint`.
- Make `admin/seed-firestore` a script, not a route (PR 5).

**As built** (details in `server/repositories/README.md`):
- `sales-firestore.repository.ts` rewritten on `firebase-admin` like BP: collection `dailySales/{id}`, same document shape as `daily-sales.json` (ISO strings, no Timestamps; the old client-SDK code used `daily_sales` + Timestamps). Lists come back in `submittedAt` order, which is the file order. `getSalesRepository()` returns it when `DATA_BACKEND=firestore`; every getter now has a Firestore implementation, so the "still uses JSON" warning is gone.
- `ISalesRepository` gains `runInTransaction`. Shared rules moved to `sales-flows.ts` (new entry, merge on update, validation). The JSON repo takes a data folder (tests), returns copies (the GET route sorted the in-memory list in place), and gets the same queue + rollback as BP. `seedSales(db, entries)` is there for the PR 5 seed script.
- Routes: PUT, DELETE and approve run read + check + write in `runInTransaction` (two approvals at once cannot both pass); POST too, so JSON loads the file inside the queue. `GET /api/daily-sales/:id` read Firestore `daily_sales` directly (broken in JSON mode); it now uses the repository. An unknown id gives 404 instead of 500 (`server/utils/sales.ts`). `financeRoutesRequireAuth.spec.ts` checks the four sales write routes use `runInTransaction`.
- Sidebar: `menu` and `pages/:pageKey` already used Access Control since PR 1 — no change.
- `/api/users/*` (used by `pages/admin/users.vue`) now reads and writes Access Control users through `server/utils/user-view.ts`: `role` = `primaryRole`; `?role=` matches any of the user's roles; create sets `roles: [role]`; update makes `role` the primary role (added to roles if missing); DELETE is still a soft delete (`isActive: false`, which also disables the Auth account on Firestore). `password` and `posNumber` are not stored (the mock did not use the password either). `server/utils/user-service.ts` (mock) removed.
- `admin/test-endpoint` removed. `admin/seed-firestore` stays until PR 5.
- Tests: `salesRepository.contract.spec.ts` (14 cases × JSON + Firestore): reads, copies, date range, status, add / update / delete + validation, reads after writes in one unit, rollback, 5 concurrent approvals (one wins), round trip of the real `daily-sales.json`. `userView.spec.ts` for the users mapping. Smoke test of the built server, JSON and emulator seeded with `public/data`: GET daily-sales list / by id / unknown id 404, users by role / by id / 404, sidebar menu; test-endpoint 404.

### PR 5 — Server runtime + security — ✅ merged #197 (Dec 8, 2026)
- `nuxt.config.ts`:
  - `nitro.preset = 'firebase'`
  - `firebase: { gen: 2, nodeVersion: '20', serverFunctionName: 'nuxtServer', httpsOptions: { region: 'asia-southeast1' } }`
  - These option names match the installed Nitro 2.12.9 (`presets/firebase/types.d.ts`).
- `firebase-admin.ts`:
  - on Google Cloud, call `initializeApp()` with default credentials
  - keep the JSON key file for local dev only
- **Fail closed.** When `NODE_ENV === 'production'` (or `DATA_BACKEND === 'firestore'`), auth must never use the dev bypass. A missing Admin SDK gives 503.
- Require login on finance GET routes (D6). Extend the guard test to `*.get.ts`.
- Daily Sales, `users/*` and `sidebar/pages` have no login / role check yet (found in PR 4): add `requireServerRole` to their write routes (approve = owner); take `submittedBy` / `approvedBy` from the token, not the body or the approve route's hard-coded owner fallback. The sales composable and store call `$fetch`, so they must move to `getApiFetch()` first.
- `firestore.rules`: deny all client access, because only the server reads and writes. `storage.rules` likewise if added.
  - ⚠️ Found in PR 1: the client reads `users/{uid}` at login (`composables/useAuth.ts`: roles, `isActive`, display name). Before denying all, either allow a signed-in user to read only their own `users/{uid}`, or move that read to an API route.
- Seed script `scripts/seed-firestore.ts`:
  - uses the Admin SDK and `--project`
  - imports the configuration files, plus test data when `--with-test-data` is given
  - is idempotent

**As built** (details in `docs/TECHNICAL/FIREBASE.md` and `API_ENDPOINTS.md`):
- `nuxt.config.ts`: preset `firebase` with the options above. The build exports `nuxtServer` from `.output/server/index.mjs`, and `.output/server/package.json` lists `firebase-functions` 7.4 + `firebase-admin` with `engines.node` 20. New dependencies: `firebase-functions` (the preset imports it) and dev `tsx` (seed script). `nuxt preview` / `node .output/server/index.mjs` no longer start a server: test the build on the Functions emulator.
- `runtimeConfig.firebaseServiceAccount` removed. It read the key at **build** time, so a key in the build environment could have ended up in the output.
- Admin SDK credentials (`server/utils/firebase-admin-options.ts`), in order: Google Cloud (`K_SERVICE` / `FUNCTION_TARGET`) → `initializeApp()` with default credentials; `FIREBASE_SERVICE_ACCOUNT`; `firebase-service-account.json`; emulator (no credentials). Nothing found → the import throws.
- **Fail closed**: `isDevAuthBypassAllowed()` is false when `NODE_ENV=production`, `DATA_BACKEND=firestore` (or unknown), or on Google Cloud. Then a missing Admin SDK gives **503** on every route.
- **Every route requires login**, GETs included (D6). Checks beyond login:
  - Access-control writes, `users/*` writes, `sidebar/pages`, both `settings/*-fees` PUTs and `admin/migrate-bill-payment-status`: owner only (`ADMIN_ROLES`). Before this PR they had no check at all; the plan only listed `users/*` and `sidebar`, but the others had the same hole.
  - Daily Sales: `requireServerPermission`, which reads the role permissions the Owner edits on /admin/access-control (the same data as the UI's `can(...)`): create / edit / delete / approve-sales. Approve = Owner by default.
  - Who did it comes from the token: Daily Sales `submittedBy` / `approvedBy` (the approve route's hard-coded owner fallback is gone); fee settings `updatedBy` (was the body). POST always creates `pending`, and PUT ignores `status` / `submittedBy`, so an entry can only be approved through the approve route.
- The guard test (`financeRoutesRequireAuth.spec.ts`) now checks every file under `server/api`: GETs call a login check before `try`, and other write routes are listed with their expected check.
- Client: the sales store, `useDailySales`, `useUser`, the access-control store, the sidebar store and the daily-record-settings store moved from `$fetch` to `getApiFetch()`.
- Removed: `admin/seed-firestore`, `init-users` and `pages/setup.vue` (they created test accounts with a known password), and the login page box that listed the staff accounts with their password.
- `firestore.rules`: deny all, except a signed-in user may read their own `users/{uid}` (the `useAuth.ts` login read stays). Writing your own user document is denied; the old rule allowed it, so anyone could give themselves roles. No `storage.rules` (Storage is unused).
- Seed: `npm run seed:firestore -- --project <id> [--with-test-data] [--delete-test-data] [--yes]` (`scripts/seed-firestore.ts` + `server/repositories/seed.ts`). `--yes` is needed for a real project. If a key is used, its project must match `--project`. `--delete-test-data` empties the MT / BP / Daily Sales collections (go-live step 5).
- Tests:
  - `serverAuth.spec.ts`: permission check
  - `serverAuthFailClosed.spec.ts`: 503 in production / firestore / Cloud, bypass only in local dev
  - `firebaseAdminOptions.spec.ts`
  - `seed.contract.spec.ts`: seed → read back → seed again → delete test data, on the emulator
  - `firestoreRules.contract.spec.ts`: rules on the emulator through REST with unsigned ID tokens
- Smoke test of the built function on the Functions + Firestore + Auth emulators (`DATA_BACKEND=firestore`, seeded by the script, Auth accounts with the real uids), 24 checks:
  - `GET /login` 200; GETs / POST without a token 401; signed-in GETs return the seeded Firestore data
  - 403 for: fee PUT as auditor, sidebar PUT as cashier, access-control user POST as auditor, MT POST by a user not in the list, sales POST as cashier, sales approve as auditor
  - owner fee PUT stores the token name, not the body's `updatedBy`
  - sales POST as auditor stores the token uid as `submittedBy` and `pending` (the body sent `approved`)
  - approve as owner stores the token uid as `approvedBy`
- For PR 6:
  - `firebase.json` has no `auth` / `functions` emulator ports. The smoke test used a temporary config; add them for `npm run emulators`.
  - The Functions emulator warns "Couldn't find firebase-functions package" in `.output/server`, but loads and runs the function. A deploy runs `npm install` from `.output/server/package.json`.
  - `DATA_BACKEND=firestore` must reach the function. The smoke test used `.output/server/.env`.

### PR 6 — CI deploys Functions + Hosting (production only)
- `main`: replace `action-hosting-deploy` with `npx firebase-tools deploy --only functions,hosting,firestore:rules --project bigt-minimart`.
- `develop`: **stop deploying** (D4). Run build + typecheck only, and delete the Hosting `staging` channel. Rename the workflow so nobody expects a staging URL.
- Add an `npm run emulators` script (build, then `firebase emulators:start --only functions,hosting,firestore` with `DATA_BACKEND=firestore`) and document it in DEPLOYMENT.md.
- Service account IAM roles for deploying Functions:
  - Cloud Functions Admin
  - Service Account User
  - Cloud Build Editor
  - Artifact Registry Administrator
  - Firebase Hosting Admin
  - Firebase Rules Admin
  - Service Usage Consumer (already granted)
- Pin the `firebase-tools` version. `@latest` broke Staging on Oct 31.
- Set `DATA_BACKEND=firestore` for the deployed function.
- Smoke check after deploy: `GET /login` returns 200, and `POST /api/money-transfer/transactions` without a token returns 401.

### Go-live (no code)
1. Before the release: full manual test on the **emulator** (MT + BP full cycle by role, send-back, 403 / 409, restart the emulator with `--import` / `--export-on-exit` to prove the data persisted).
2. Owner upgrades `bigt-minimart` to Blaze, sets a budget alert, and turns on Firestore point-in-time recovery (7-day restore).
   ⚠️ Owner also changes the password of **every** staff account in Firebase Authentication. Until PR 5 the login page listed the real accounts with `password123`, and the repository is public, so the old passwords are in git history for good.
3. Release `develop` → `main`. CI deploys Functions + Hosting.
4. **Pre-launch test on production** (nobody uses it yet): seed configuration + test data, run the same full manual test with the real accounts, check from two browsers that the data persisted.
5. Delete the test data. Seed configuration only (D5).
6. Pick the go-live date; Manager sets the opening balances.
7. After go-live: release outside shop hours. Rollback = Hosting release history + redeploy the previous function.
5. Update STATUS, FIREBASE.md, DEPLOYMENT.md and CI_CD.md. Archive this plan.

## 5. Before PR 1 (one-time checks)

**Checked Nov 30, 2026** (after `firebase login --reauth`):
- Cloud Functions API is **not enabled** on `bigt-minimart`, so no function was ever deployed. Enabling it needs Blaze.
- Firestore database `(default)` exists.
- Hosting channels: `live` (`bigt-minimart.web.app`) and `staging` (`bigt-minimart--staging-ulrdovaw.web.app`, expires 7 days after each deploy).
- The account sees 4 projects; none is a staging project for BigT.

Still to do:
- Confirm in Firebase Console:
  - the billing plan
  - that Firestore is empty
- ✅ Java for the Firestore emulator: OpenJDK 17 is installed.

## 6. Out of scope
- Moving Firestore to `asia-southeast3` (Bangkok). It would need a new project or database, and Singapore's latency is fine.
- Offline support, backups beyond Firestore's own features, and data export. Consider scheduled exports after go-live.
