# 🏗️ Repository Pattern

Data access for the Nitro API is isolated behind repositories so the storage backend
(JSON files ↔ Firestore) can be swapped without changing API routes, stores or components.

## 📊 Data Flow

```
Component → Pinia store → $fetch / $apiFetch → server/api/* route → server/utils/repositories.ts → Repository → storage
                                                                     (DATA_BACKEND)                 ├─ json:      public/data/*.json  (default)
                                                                                                    └─ firestore: Firestore via firebase-admin
```

Stores never import repositories directly — they call the API. Routes never import a repository
either: they call a getter from **`server/utils/repositories.ts`** (production launch plan, PR 1).

| Getter | `DATA_BACKEND=json` (default) | `DATA_BACKEND=firestore` |
|--------|-------------------------------|--------------------------|
| `getAccessControlRepository()` | `AccessControlJsonRepository` | `AccessControlFirestoreRepository` |
| `getSettingsRepository()` | `SettingsJsonRepository` | `SettingsFirestoreRepository` |
| `getMoneyTransferRepository()` | `moneyTransferJsonRepository` | `MoneyTransferFirestoreRepository` |
| `getBillPaymentRepository()` | `billPaymentJsonRepository` | JSON until PR 3 (warning logged once) |
| `getSalesRepository()` | `salesJsonRepository` | JSON until PR 4 (warning logged once) |

- An unknown `DATA_BACKEND` value throws (a typo never silently falls back to JSON).
- The Admin SDK (`server/utils/firebase-admin.ts`) is imported only on the first Firestore call,
  so JSON mode does not need it. The Access Control JSON repo also imports it lazily, only for
  its best-effort sync in `updateUser`.
- Firestore repositories use **`firebase-admin`**, never the client SDK: the server is trusted
  and security rules do not apply to it.

## 📁 Repositories

| Domain | Interface | JSON | Firestore | Data |
|--------|-----------|------|-----------|------|
| Daily Sales | `ISalesRepository` (`types/repositories.ts`) | `sales-json.repository.ts` | `sales-firestore.repository.ts` (client SDK, not wired — PR 4) | `daily-sales.json` |
| Money Transfer | `IMoneyTransferRepository` (`types/repositories.ts`) | `money-transfer-json.repository.ts` | `money-transfer-firestore.repository.ts` | JSON: `money-transfer-{transactions,balances,summaries,favorites}.json` · Firestore: `mtTransactions/{id}`, `mtSummaries/{date}`, `mtBalances/{date}`, `mtFavorites/{id}` (same document shape as the JSON records) |
| Bill Payment | — (class only) | `bill-payment-json.repository.ts` | — (PR 3) | `bill-payment-{transactions,balances,summaries,favorites}.json` |
| Access Control | `IAccessControlRepository` (`access-control.repository.ts`) | `access-control-json.repository.ts` | `access-control-firestore.repository.ts` | JSON: `users.json`, `roles.json`, `permissions.json`, `role-permissions.json`, `sidebar-menu.json` · Firestore: `users/{uid}`, `roles/{id}`, `permissions/{id}`, `rolePermissions/{roleId}`, `sidebarMenu/main` (`{ menu }`) |
| Settings (fee configs) | `ISettingsRepository` (`settings.repository.ts`) | `settings-json.repository.ts` | `settings-firestore.repository.ts` | JSON: `{money-transfer,bill-payment}-fee-config.json` · Firestore: `settings/moneyTransferFees`, `settings/billPaymentFees` |

Firestore notes:
- `roles`, `permissions` and `users` keep the JSON file order with a `sortOrder` field, which is
  never returned. `seedAccessControl(db, data)` (`access-control-firestore.repository.ts`) writes
  the JSON content with `sortOrder` = index; new users get `sortOrder` = creation time.
- The client reads `users/{uid}` at login (`composables/useAuth.ts`), so the user document keeps
  the same field names as `users.json`.
- With no saved fee config, both Settings implementations return the defaults in
  `settings.repository.ts`.

## 🔒 Units of work (`runInTransaction`)

Money Transfer write routes read, compute, then write several records (transaction + balance +
summary). They wrap their body in `getMoneyTransferRepository().runInTransaction(async (repo) => …)`
and use only `repo` inside, so the checks and all writes happen as one unit:

| | JSON | Firestore |
|---|---|---|
| Isolation | units run one at a time (queue) | one Firestore transaction, retried by Firestore on conflict |
| Error inside | in-memory data put back and the files re-saved | nothing is written |
| Reads after writes | in memory | `FirestoreUnitOfWork` (`firestore-unit-of-work.ts`) keeps writes until the end, so reads see them |

Do not nest `runInTransaction`. The callback may run more than once on Firestore — keep it free of
side effects other than repository calls (logging is fine).

Shared rules: `money-transfer-flows.ts` (completeStep1/2, requestCorrection, setOpeningBalance,
completeDraftTransaction, validation) is used by both implementations. On Firestore a whole document
is replaced on update, so a field set to `undefined` (send-back clears `step2`, …) is removed, the
same as in the JSON file.

## 💾 Usage in an API route

```typescript
// server/api/money-transfer/transactions/index.get.ts
import { getMoneyTransferRepository } from '~/server/utils/repositories'

export default defineEventHandler(async (event) => {
  const { date } = getQuery(event) as { date: string }
  const transactions = await getMoneyTransferRepository().getTransactionsByDate(date)
  return { success: true, data: transactions, count: transactions.length }
})
```

## 🧪 Contract tests

`tests/unit/server/*.contract.spec.ts` run the same cases against every implementation of a domain:

- `npm test` — the JSON implementation (temp folder); the Firestore suite is skipped
- `npm run test:emulator` — starts the Firestore emulator (`firebase-tools` 14.2.0 via npx, needs
  Java 17), runs `vitest run contract` against JSON + Firestore, then stops the emulator.
  The emulator project is `demo-bigt-minimart`, which never touches the real project.

## 🔁 Workflow send-back (`needs_correction`)

Auditor or Owner sending a day back goes to Manager in both services — the repository keeps Step 1
and the transactions, clears Step 2 / audit / owner decision and stores `correctionNotes` +
`needsCorrectionFrom` (the status it was sent back from).

| Service | Method |
|---|---|
| Money Transfer | `repo.requestCorrection(date, { notes, requestedBy })` (`IMoneyTransferRepository`, logic in `money-transfer-flows.ts`) |
| Bill Payment | `billPaymentJsonRepository.submitAudit` / `submitOwnerApproval` with outcome / decision `needs_correction` |

## 🔥 Migrating to Firestore

Plan and order: [PRODUCTION_LAUNCH_PLAN.md](../../docs/DEVELOPMENT/PRODUCTION_LAUNCH_PLAN.md).
Done: factory + Access Control + Settings (PR 1), Money Transfer (PR 2). Next: Bill Payment (PR 3),
Daily Sales + users/sidebar clean-up (PR 4). For each domain: Firestore repo on `firebase-admin`
against the same interface, a contract test, then switch its getter in `server/utils/repositories.ts`.

## 🔐 Security

- **JSON**: no built-in security — development only, not for production user data
- **Firestore**: accessed only by the server through the Admin SDK; client rules are tightened in PR 5
- Money Transfer + Bill Payment write routes check the Firebase ID token and role with
  `requireServerRole(event, roles)` (`server/utils/serverAuth.ts`); roles come from
  `getAccessControlRepository()`

## 📚 Related Documentation

- [STATE_MANAGEMENT_ARCHITECTURE.md](../../docs/TECHNICAL/STATE_MANAGEMENT_ARCHITECTURE.md)
- [DATABASE_SCHEMA.md](../../docs/TECHNICAL/DATABASE_SCHEMA.md)
- [API_ENDPOINTS.md](../../docs/TECHNICAL/API_ENDPOINTS.md)

---

**Last Updated**: Nov 30, 2026
**Status**: Factory in place (JSON default); Access Control + Settings + Money Transfer on Firestore; BP / Sales on JSON
