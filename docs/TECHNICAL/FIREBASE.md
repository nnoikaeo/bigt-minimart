# Firebase Setup & Hosting

> Single source of truth for Firebase configuration and deployment.
> Merged from: FIREBASE_SETUP.md, FIREBASE_HOSTING_SETUP.md

**Last Updated**: Oct 16, 2026

---

## Project Details

| Property | Value |
|----------|-------|
| Project ID | `bigt-minimart` |
| Auth Domain | `bigt-minimart.firebaseapp.com` |
| Region | `asia-southeast1` (Bangkok) |
| Plan | Spark (Free) |

---

## Services

| Service | Status | Notes |
|---------|--------|-------|
| Authentication | Enabled | Email/Password — used by the app |
| Firestore | Enabled | asia-southeast1 — **not used yet**; app data is JSON in `public/data/` |
| Storage | Enabled | Unused in Phase 1 |
| Hosting | Enabled | CI/CD integrated |
| Cloud Functions | Configured | `nuxtServer` (Nitro server, Node 20) |

### Auth Config
- Token Expiry: 1 hour
- Refresh Token: 30 days
- Auto Logout: 30 minutes inactivity

---

## Environment Variables

### .env (copy from `.env.example`)

Read in `nuxt.config.ts` → `runtimeConfig.public.*`:

```
FIREBASE_API_KEY=<api-key>
FIREBASE_AUTH_DOMAIN=bigt-minimart.firebaseapp.com
FIREBASE_PROJECT_ID=bigt-minimart
FIREBASE_STORAGE_BUCKET=<bucket>
FIREBASE_MESSAGING_SENDER_ID=<sender-id>
FIREBASE_APP_ID=<app-id>
```

### Server-side (Firebase Admin SDK)

`server/utils/firebase-admin.ts` picks credentials with `resolveAdminAppConfig`
(`server/utils/firebase-admin-options.ts`), in this order:

| # | When | Credentials |
|---|------|-------------|
| 1 | On Google Cloud (`K_SERVICE` or `FUNCTION_TARGET` set — the deployed `nuxtServer` function) | `initializeApp()` with the function's default credentials. No key is deployed. |
| 2 | `FIREBASE_SERVICE_ACCOUNT` holds the key JSON | that key (local dev / scripts) |
| 3 | `firebase-service-account.json` in the project root (git-ignored) | that key (local dev) |
| 4 | `FIRESTORE_EMULATOR_HOST` or `FIREBASE_AUTH_EMULATOR_HOST` set | no credentials, project from `GCLOUD_PROJECT` |

The key is read at runtime, never put into the build (`runtimeConfig.firebaseServiceAccount` was removed in launch plan PR 5).

**Auth fails closed.** If Firebase Admin cannot load, `server/utils/serverAuth.ts` uses the dev bypass
(no token check, no role check, placeholder user) **only** for local development: never when `NODE_ENV=production`,
`DATA_BACKEND=firestore`, or on Google Cloud (`isDevAuthBypassAllowed`). There every route answers **503**.

Every API route requires login (`requireServerAuth`); see [API_ENDPOINTS.md](./API_ENDPOINTS.md) for the role
(`requireServerRole`) and permission (`requireServerPermission`, Daily Sales — reads the role permissions) checks.

Firebase Auth accounts have no display name. `requireServerAuth` takes the name stored on records
from the users list by `uid` (`getAccessControlRepository().getUserById`: `public/data/users.json`,
or Firestore `users/{uid}` when `DATA_BACKEND=firestore`), then falls back to the token name, then the email.

### Data backend (`DATA_BACKEND`)

Read by `server/utils/repositories.ts` on each call (see `server/repositories/README.md`):

| Value | Data |
|-------|------|
| unset / `json` | `public/data/*.json` — local development (default) |
| `firestore` | Firestore through `firebase-admin`: Access Control (`users`, `roles`, `permissions`, `rolePermissions`, `sidebarMenu`) `settings/*` fee configs, Money Transfer (`mtTransactions`, `mtSummaries`, `mtBalances`, `mtFavorites`), Bill Payment (`bpTransactions`, `bpSummaries`, `bpBalances`, `bpFavorites`) and Daily Sales (`dailySales`) |

Any other value throws. Production will set `firestore` on the deployed function (PR 6).

### Firestore emulator (tests)

`firebase.json` → `emulators.firestore.port = 8080`. `npm run test:emulator` runs
`firebase-tools@14.2.0 emulators:exec --only firestore --project demo-bigt-minimart "vitest run contract"`
(needs Java 17; test files run one at a time because each clears the emulator; test timeout 60 s, because
Firestore retries the concurrent-unit tests with backoff and they can pass 5 s on the emulator). The `demo-` project ID keeps the emulator away from the real project. The
Admin SDK talks to the emulator whenever `FIRESTORE_EMULATOR_HOST` is set.

---

## Hosting Configuration

### .firebaserc

```json
{
  "projects": {
    "default": "bigt-minimart"
  }
}
```

### firebase.json

Summary (see the file for cache headers):

```json
{
  "hosting": {
    "public": ".output/public",
    "rewrites": [{ "source": "**", "function": "nuxtServer" }],
    "cleanUrls": true,
    "trailingSlashBehavior": "REMOVE"
  },
  "firestore": { "rules": "firestore.rules" },
  "functions": { "source": ".output/server", "runtime": "nodejs20" }
}
```

---

## Deployment

### Architecture

```
Develop branch push → GitHub Actions → Build → Deploy to Staging (7-day preview)
Main branch push    → GitHub Actions → Build → Deploy to Production (live)
```

Details: [DEPLOYMENT.md](../DEVELOPMENT/DEPLOYMENT.md) · [CI_CD.md](../DEVELOPMENT/CI_CD.md)

### GitHub Secrets Required

| Secret | Value |
|--------|-------|
| `FIREBASE_PROJECT_ID` | Firebase Project ID |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Service account JSON (full contents) |

### Commands

```bash
# Local test of production build
npm run build && npm run preview    # http://localhost:3000

# Manual deploy
firebase deploy --only functions,hosting
```

### Rollback

Firebase Console → Hosting → Release history → select previous release → Rollback

```bash
firebase hosting:channel:list
firebase hosting:clone <source> <target>
```

---

## Firestore Security Rules

Only the server reads and writes Firestore (Admin SDK — rules do not apply to it), so `firestore.rules`
(launch plan PR 5) denies browsers everything, with one exception: a signed-in user may **read** their own
`users/{uid}`, because `composables/useAuth.ts` reads roles, `isActive` and the display name there at login.
Nobody can write their own user document (no self-granted roles).

```
match /users/{userId} {
  allow read: if request.auth != null && request.auth.uid == userId;
  allow write: if false;
}
match /{document=**} {
  allow read, write: if false;
}
```

Tested on the emulator: `tests/unit/server/firestoreRules.contract.spec.ts` (`npm run test:emulator`).
Deployed with `firebase deploy --only firestore:rules` (CI from PR 6). No Storage is used, so there is no `storage.rules`.

## Seeding Firestore (`npm run seed:firestore`)

`scripts/seed-firestore.ts` (runs with `tsx`; logic in `server/repositories/seed.ts`) writes `public/data` into Firestore
with the Admin SDK. Idempotent (documents written by id).

```bash
# configuration only: users + roles, permissions, role permissions, sidebar menu, fee configs
npm run seed:firestore -- --project bigt-minimart --yes
# + MT / BP / Daily Sales test data (pre-launch test on production)
npm run seed:firestore -- --project bigt-minimart --yes --with-test-data
# go-live: empty the MT / BP / Daily Sales collections first, then seed configuration only
npm run seed:firestore -- --project bigt-minimart --yes --delete-test-data
```

- `--yes` is required for a real project; not needed on the emulator (`FIRESTORE_EMULATOR_HOST`).
- Credentials: the emulator, `FIREBASE_SERVICE_ACCOUNT` / `firebase-service-account.json` (its project must match
  `--project`), or Application Default Credentials (`gcloud auth application-default login`).
- ⚠️ Seeding configuration overwrites users / roles / permissions / sidebar / fee settings with `public/data` —
  do not run it on a project that is already in use.
- It does not create Firebase Auth accounts: the uids in `users.json` must already exist in Authentication.

---

## Quotas & Cost

### Free Tier Limits
- Reads: 50,000/day
- Writes: 50,000/day
- Deletes: 20,000/day
- Storage: 1 GB

### Current Usage (Phase 1)
- Estimated daily writes: 20-30
- Estimated daily reads: 100-200
- Storage: <10 MB
- **Status**: Well within free tier

### Scaling
- Upgrade to Blaze (pay-as-you-go) if >50K daily ops
- Estimated cost at 1M ops/month: ~$5-10
