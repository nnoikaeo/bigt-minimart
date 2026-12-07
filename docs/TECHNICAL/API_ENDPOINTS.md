# 🔌 API Endpoints

> Generated from the actual route files in `server/api/` (Nitro file-based routing).
> **Every route requires login** (launch plan PR 5, D6): it calls `requireServerAuth(event)` (or the stricter
> `requireServerRole` / `requireServerPermission`) before its `try` → 401 without a valid Firebase ID token.
> Caller identity comes from the token (sent automatically by `getApiFetch()` / the `$apiFetch` plugin), never from
> the request body; the display name and roles come from the users list (`users.json` or Firestore `users`).
> Without Firebase Admin the server answers 503 — the dev bypass works only locally (JSON backend, not production).
> Guard test: `tests/unit/server/financeRoutesRequireAuth.spec.ts` checks every file under `server/api`.
> 🔒 below marks a role or permission check on top of login:
> - GET routes: any signed-in user (no 🔒)
> - 🔒 owner = `requireServerRole(event, ADMIN_ROLES)` — users, roles, role permissions, sidebar access, fee settings, admin
> - 🔒 `perm` = `requireServerPermission(event, …)` — Daily Sales; the role permissions the Owner sets on /admin/access-control
> Finance write routes also check the role (`requireServerRole` → 403) and the day status (`assertDayStatus` → 409, Thai message), BUG-037:
> Manager-side routes (transactions, opening balance, favorites, init, Step 1, Step 2) = manager / assistant_manager / owner;
> `audit` (incl. Auditor send-back) = auditor; `approve` (incl. Owner send-back) and BP `migrate-status` = owner.
> Day status: transactions + opening balance + Step 1 = no summary / `step1_in_progress` / `needs_correction`; Step 2 = `step1_completed`;
> audit = `step2_completed*`; approve = `audited*` (`server/utils/financeGuards.ts`).

## Base URL
```
/api/
```

---

## Money Transfer (`/api/money-transfer`) — FLOW 2

### Transactions
```
GET    /api/money-transfer/transactions                 List (query: date, status, type)
POST   /api/money-transfer/transactions             🔒  Create (transfer/withdrawal → draft; owner_deposit → completed); creates the day's summary if missing
PUT    /api/money-transfer/transactions/:id         🔒  Update transaction (a draft stays draft; recordedBy cannot be changed)
DELETE /api/money-transfer/transactions/:id         🔒  Delete (draft) transaction
POST   /api/money-transfer/transactions/:id/complete 🔒 Draft → completed ("ดำเนินการ"; checks funds)
PUT    /api/money-transfer/transactions/:id/status  🔒  Change status (+ statusNote)
```

**Draft queue** (spec: `docs/REQUIREMENTS/DRAFT_QUEUE_AND_CASH_LOAN.md`):
- `POST` ignores any client `status` — the server decides: transfer/withdrawal start as `draft` (no balance impact), `owner_deposit` is `completed` immediately.
- `/complete` checks the source of funds: transfer → `bankAccount`, withdrawal → `transferCash`. Not enough → `400` with Thai message and `data: { reason: 'insufficient_funds', available, required }`.
- `/status` transitions: `completed → on_hold`, `on_hold → completed | cancelled`, `draft → cancelled` (bank-app step failed; no balance change). `on_hold → completed` also sets a new `completedAt` (order of the before → after replay).

### Balances
```
GET    /api/money-transfer/balances/current             Current balance
GET    /api/money-transfer/balances/previous            Previous day balance (carryover)
GET    /api/money-transfer/balances/:date               Balance for date
POST   /api/money-transfer/balances/opening         🔒  Set opening balance (carryover / manual); creates the day's summary if missing
```

### Daily Summaries (Workflow)
```
GET    /api/money-transfer/summaries                    List summaries (history page)
GET    /api/money-transfer/summaries/:date              Summary for date
POST   /api/money-transfer/summaries/:date/init     🔒  Initialize day (not called on page load — BUG-042)
POST   /api/money-transfer/summaries/:date/complete-step1   🔒  Manager: finish recording
POST   /api/money-transfer/summaries/:date/complete-step2   🔒  Manager: cash count
POST   /api/money-transfer/summaries/:date/audit    🔒  Auditor: audited / audited_with_issues / needs_correction
POST   /api/money-transfer/summaries/:date/approve  🔒  Owner: approved / approved_with_notes / needs_correction
```

`needs_correction` (Auditor or Owner) sends the day back to Manager, same as BP: keeps Step 1 and the
transactions, clears `step2` / `auditorVerification` / `ownerApproval`, and stores `correctionNotes`,
`needsCorrectionFrom` (status it was sent back from) and `correctionRequestedAt/By`
(`requestCorrection` in `server/repositories/money-transfer-flows.ts`).

Every MT write route that reads then writes (favorites POST included) runs its body in `getMoneyTransferRepository().runInTransaction` (all-or-nothing; one Firestore transaction when `DATA_BACKEND=firestore`).

### Favorites
```
GET    /api/money-transfer/favorites
POST   /api/money-transfer/favorites                🔒  Add (order = highest in the tab + 1, BUG-061)
PUT    /api/money-transfer/favorites/:id            🔒
DELETE /api/money-transfer/favorites/:id            🔒
```

Who recorded / completed each step (`recordedBy[Name]`, `step1` / `step2` / `auditorVerification` /
`ownerApproval.completedBy[Name]`, `correctionRequestedBy`, `openingBalanceSetBy`) comes from the token;
the body's user fields are ignored (BUG-052).

---

## Bill Payment (`/api/bill-payment`) — FLOW 3

Every BP write route that reads then writes (all except favorites PUT / DELETE) runs its body in
`getBillPaymentRepository().runInTransaction` (all-or-nothing; one Firestore transaction when
`DATA_BACKEND=firestore`). Adding, updating or deleting a transaction recalculates the day's balance
in the same unit.

### Transactions
```
GET    /api/bill-payment/transactions                   List
POST   /api/bill-payment/transactions               🔒  Create (bill_payment → draft; owner_deposit → completed); creates the day's summary if missing
PUT    /api/bill-payment/transactions/:id           🔒  Update transaction (a draft stays draft)
DELETE /api/bill-payment/transactions/:id           🔒  Delete (draft) transaction
POST   /api/bill-payment/transactions/:id/complete  🔒  Draft → completed ("ดำเนินการ"; bill_payment checks bankAccount)
PUT    /api/bill-payment/transactions/:id/status    🔒  Change status (+ statusNote) — incl. draft → cancelled
```

Same draft queue as Money Transfer: `POST` decides the status server-side; `/complete` returns `400` (`reason: 'insufficient_funds'`) when `bankAccount < amount`.

### Balances
```
GET    /api/bill-payment/balances/current
GET    /api/bill-payment/balances/previous
GET    /api/bill-payment/balances/:date
POST   /api/bill-payment/balances/opening           🔒  Set opening balance; creates the day's summary if missing
```

### Daily Summaries (Workflow)
```
GET    /api/bill-payment/summaries
GET    /api/bill-payment/summaries/:date
POST   /api/bill-payment/summaries/:date/init       🔒  Initialize day (not called on page load — BUG-042)
POST   /api/bill-payment/summaries/:date/complete-step1   🔒
POST   /api/bill-payment/summaries/:date/complete-step2   🔒
POST   /api/bill-payment/summaries/:date/audit            🔒
POST   /api/bill-payment/summaries/:date/approve          🔒
```

### Favorites
```
GET    /api/bill-payment/favorites
POST   /api/bill-payment/favorites                  🔒  Add (order = highest in the tab + 1, BUG-061)
PUT    /api/bill-payment/favorites/:id              🔒
DELETE /api/bill-payment/favorites/:id              🔒
```

### Migration
```
POST   /api/bill-payment/migrate-status             🔒  Legacy status → UnifiedTransactionStatus (idempotent)
```

---

## Daily Sales (`/api/daily-sales`) — FLOW 1
```
GET    /api/daily-sales                                 List records
GET    /api/daily-sales/:id                             Get record
POST   /api/daily-sales                             🔒  create-sales — submittedBy = token uid; status always pending
PUT    /api/daily-sales/:id                         🔒  edit-sales — body status / submittedBy ignored
DELETE /api/daily-sales/:id                         🔒  delete-sales
POST   /api/daily-sales/:id/approve                 🔒  approve-sales (Owner by default) — approvedBy = token uid
```
Unknown id → 404. PUT, DELETE and approve check the entry and write it in one unit
(`getSalesRepository().runInTransaction`).

---

## Settings (`/api/settings`)
```
GET    /api/settings/money-transfer-fees                Fee config
PUT    /api/settings/money-transfer-fees            🔒  owner — updatedBy = token name (body value ignored)
GET    /api/settings/bill-payment-fees
PUT    /api/settings/bill-payment-fees              🔒  owner — updatedBy = token name (body value ignored)
```

---

## Users (`/api/users`)
```
GET    /api/users?role=cashier                          Active users; role = any of the user's roles
GET    /api/users/:id                                   404 when unknown
POST   /api/users                                   🔒  owner — one role → roles [role], primaryRole role
PUT    /api/users/:id                               🔒  owner — role → primaryRole (added to roles if missing)
DELETE /api/users/:id                               🔒  owner — soft delete (isActive: false)
```
`POST /api/init-users` (created test accounts with a known password) and `pages/setup.vue` were removed in PR 5.
Single-role view (used by `pages/admin/users.vue`) of the Access Control users: each user has
`role` = `primaryRole`. Same data as `/api/access-control/users` (launch plan PR 4; mock data before).
`password` and `posNumber` are validated but not stored.

## Access Control (`/api/access-control`)
```
GET    /api/access-control/permissions                  All permissions
GET    /api/access-control/roles                        All roles
GET    /api/access-control/roles/:id/permissions
PUT    /api/access-control/roles/:id/permissions    🔒  owner
GET    /api/access-control/users
POST   /api/access-control/users                    🔒  owner
PUT    /api/access-control/users/:id                🔒  owner
DELETE /api/access-control/users/:id                🔒  owner
```

## Sidebar (`/api/sidebar`)
```
GET    /api/sidebar/menu                                Menu filtered by role
PUT    /api/sidebar/pages/:pageKey                  🔒  owner — update page access
```

## Admin (`/api/admin`) — dev / maintenance
```
POST   /api/admin/migrate-bill-payment-status       🔒  owner — dry-run + apply status migration (JSON files)
```
Seeding Firestore is a script, not a route: `npm run seed:firestore` ([FIREBASE.md](./FIREBASE.md)).
`POST /api/admin/seed-firestore` was removed in PR 5.

---

## Response Format

### Success
```json
{
  "success": true,
  "data": { },
  "count": 10
}
```
(`count` is included on list endpoints.)

### Error
Errors are thrown with Nitro `createError`:
```json
{
  "statusCode": 500,
  "message": "Failed to fetch transactions: <reason>"
}
```

---

## Not Implemented Yet (planned in v1.0 spec)
Expenses (`/api/expenses/*`), Reports (`/api/reports/*`), Export (`/api/export/*`), Audit Logs (`/api/audit-logs`).

---

**Last Updated**: Dec 8, 2026
**Version**: 2.0
