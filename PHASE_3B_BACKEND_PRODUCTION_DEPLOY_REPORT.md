# Phase 3B Backend Production Deploy Report

Date: 2026-05-25

## 1. Final status

PARTIAL

Backend deployment is complete and serving the new Cloud Run revision. Public and unauthenticated smoke tests passed. OWNER/ADMIN/SELLER token-based smoke tests were not run because Firebase ID tokens were not available locally.

No rollback was executed.

## 2. Git

- Branch: `main`
- Commit: `2df7955 test(api): fix phase3 seller auth fixture for global Firebase guard (#3)`
- Dirty files before production mutation: only `PHASE_3B_BACKEND_PRODUCTION_DEPLOY_REPORT.md`
- Production-affecting dirty files: none

## 3. Build/test

| Gate | Result |
| --- | --- |
| `npm run prisma:generate` | PASS |
| `npm run build` | PASS |
| `npm test` | PASS, 16 suites / 73 tests |

## 4. Backup

- Cloud SQL instance: `ivs-trust-postgres`
- Backup ID: `1779642924585`
- Type: `ON_DEMAND`
- Status: `SUCCESSFUL`
- Description: `phase3b-predeploy-20260525-001500`
- Confirmation: reconfirmed through `gcloud sql backups list`

## 5. Migration

- Method: Cloud Run Jobs using new backend image and existing production Cloud SQL/Secret Manager config
- Image: `asia-southeast1-docker.pkg.dev/ecommerce-acf/ivs-trust-platform/ivs-trust-platform-api:phase3b-20260525-022633`
- Pre-migration status: confirmed pending migration was exactly `20260524173000_phase_8_admin_qr_auth_alert_resolution`
- Migration command: `npx prisma migrate deploy`
- Migration job: `phase3b-migrate-deploy-20260525-023118`
- Post-migration status: database schema is up to date

Schema verification passed for:

- `users.firebase_uid`
- `users_firebase_uid_key`
- `ScanRiskEventStatus`
- `scan_risk_events.status`
- `scan_risk_events.resolved_at`
- `scan_risk_events.resolved_by_id`
- `scan_risk_events.resolution_note`
- `scan_risk_events_status_idx`

## 6. Bootstrap

OWNER bootstrap:

- Email: `nmi.triet@gmail.com`
- Firebase UID: set to confirmed OWNER UID
- OWNER role assigned: yes
- Verification: PASS

ADMIN bootstrap:

- Email: `n.bi2993@gmail.com`
- Result: pending
- Reason: the repo currently has an idempotent OWNER bootstrap script only; no existing safe ADMIN bootstrap path was present

No public admin registration was added.

## 7. Cloud Run

- Service: `ivs-trust-platform-api`
- Project: `ecommerce-acf`
- Region: `asia-southeast1`
- Previous rollback revision: `ivs-trust-platform-api-00002-j7d`
- New revision: `ivs-trust-platform-api-00003-wok`
- Final traffic: `ivs-trust-platform-api-00003-wok=100%`
- Rollback revision availability: confirmed
- `ALLOW_INSECURE_AUTH_HEADERS=false`: confirmed

Runtime env summary:

- `NODE_ENV=production`
- `ALLOW_INSECURE_AUTH_HEADERS=false`
- `API_PUBLIC_BASE_URL=https://api.acfmart.vn`
- `QR_HMAC_ACTIVE_KID=v1`
- `QR_HMAC_ALGORITHM=HMAC-SHA256`
- `FIREBASE_PROJECT_ID=ecommerce-acf`
- `FRONTEND_ORIGINS` includes `https://qr.acfmart.vn`, `https://acfmart.vn`, `https://acfmart.store`, `https://acfmart.cloud`, `https://acfmart.online`
- Existing `https://qrverifiedbyivs.web.app` origin was preserved
- Secret-backed values remained masked through Secret Manager: `DATABASE_URL`, `REDIS_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `QR_HMAC_KEYS`

## 8. Domain

- Domain tested: `https://api.acfmart.vn`
- `GET /health`: 200
- `GET /v1/admin/qr/dashboard` without token: 401, not 404
- Route status: `api.acfmart.vn` is serving the new backend route surface through Cloud Run

## 9. Smoke tests

| Test | Expected | Actual | Status |
| --- | --- | --- | --- |
| `GET /health` | 200 | 200 | PASS |
| `GET /v1/verify/not-a-known-token` | 200 or sanitized INVALID response, unauthenticated | 200, `INVALID` | PASS |
| `GET /v1/admin/qr/dashboard` without token | 401 or 403, not 404 | 401 | PASS |
| OWNER `GET /v1/admin/qr/dashboard` | 200 | Firebase ID token unavailable | NOT RUN |
| ADMIN `GET /v1/admin/qr/dashboard` | 200 if ADMIN bootstrap completed | ADMIN bootstrap pending / token unavailable | NOT RUN |
| SELLER `GET /v1/admin/qr/dashboard` | 403 | Firebase ID token unavailable | NOT RUN |
| CORS preflight from `https://qr.acfmart.vn` | allowed | 204, allowed origin returned | PASS |
| CORS preflight from `https://acfmart.cloud` | allowed | 204, allowed origin returned | PASS |

To run the token-based smoke tests, obtain a Firebase ID token from a signed-in session for the corresponding Firebase user, then call:

```powershell
Invoke-WebRequest `
  -Uri "https://api.acfmart.vn/v1/admin/qr/dashboard" `
  -Headers @{ Authorization = "Bearer <FIREBASE_ID_TOKEN>" } `
  -SkipHttpErrorCheck
```

Do not paste Firebase ID tokens into logs, reports, or chat.

## 10. Rollback

Rollback command prepared:

```powershell
gcloud run services update-traffic ivs-trust-platform-api `
  --region=asia-southeast1 `
  --project=ecommerce-acf `
  --to-revisions=ivs-trust-platform-api-00002-j7d=100
```

- Rollback executed: no
- Final serving revision: `ivs-trust-platform-api-00003-wok`
- Database destructive rollback: not attempted
- Cloud SQL backup `1779642924585` remains the last-resort restore point

## 11. Remaining risks

- OWNER token smoke was not run.
- ADMIN bootstrap is pending.
- ADMIN token smoke was not run.
- SELLER token smoke was not run.
- Frontend deployment was not included.
- ACFMart frontend dependency audit was not included.

## 12. Next steps

1. Run OWNER dashboard smoke with a real OWNER Firebase ID token.
2. Add or confirm an idempotent ADMIN bootstrap path, then run ADMIN smoke.
3. Run SELLER negative smoke with a real SELLER Firebase ID token.
4. Deploy QRVerified frontend only after backend role-token smoke is completed.
5. Add QR camera scanner.
6. Migrate `acfmart.cloud/admin` to real data if any mock remains.

## Phase 3B.1 Production RBAC Token Smoke Tests

Date/time: 2026-05-25 02:50 Asia/Saigon

Backend revision tested: `ivs-trust-platform-api-00003-wok`

Public baseline recheck:

| Test | Expected | Actual | Status |
| --- | --- | --- | --- |
| `GET /health` | 200 | 200 | PASS |
| `GET /v1/verify/not-a-known-token` | 200 `INVALID`, no auth | 200 `INVALID` | PASS |
| `GET /v1/admin/qr/dashboard` without token | 401 or 403, not 404 | 401 | PASS |

OWNER token smoke:

| Field | Result |
| --- | --- |
| Status | NOT RUN |
| HTTP status | not available |
| Firebase user check | FOUND, email `nmi.triet@gmail.com`, emailVerified=true, disabled=false |
| Reason | Local custom token creation failed because the current operator credential lacks `iam.serviceAccounts.signBlob` on the available service accounts. No OWNER Firebase ID token was available locally. |

SELLER token smoke:

| Field | Result |
| --- | --- |
| Status | NOT RUN |
| HTTP status | not available |
| Seller identity discovery | no suitable active production user found with non-null `firebaseUid`, SELLER role, and active linked seller profile |
| Reason | No real production SELLER login identity is currently available for safe Firebase ID token generation. |

ADMIN token smoke:

| Field | Result |
| --- | --- |
| Status | NOT RUN |
| HTTP status | not available |
| Firebase user check | FOUND, email `n.bi2993@gmail.com`, emailVerified=true, disabled=false |
| Reason | ADMIN bootstrap remains pending. The repo currently has an idempotent OWNER bootstrap path only, and no safe ADMIN bootstrap path was executed. |

Secret/token handling:

- Firebase ID tokens printed: NO
- Firebase custom tokens printed: NO
- Refresh/access tokens printed: NO
- Service account JSON/private keys printed: NO
- Database URLs/passwords printed: NO
- Tokens written to repo files: NO

Production mutation during Phase 3B.1:

- Deploy/migration/bootstrap/Cloud Run service change: NO
- Database data mutation: NO
- Dependency/frontend change: NO
- Temporary read-only Cloud Run discovery job was created and deleted for SELLER identity lookup; it did not mutate application data or service traffic.

Final recommendation for frontend deployment:

NO-GO until OWNER token smoke returns HTTP 200. After OWNER passes, SELLER smoke remains pending unless a real Firebase-linked SELLER identity is created or identified.

Manual OWNER token smoke path:

1. Log in to the production frontend as `nmi.triet@gmail.com`.
2. In that same browser session, obtain a Firebase ID token from the app's initialized Firebase Auth instance using `currentUser.getIdToken(true)`.
3. Use the token only in a local shell variable and call:

```powershell
Invoke-WebRequest `
  -Uri "https://api.acfmart.vn/v1/admin/qr/dashboard" `
  -Headers @{ Authorization = "Bearer $env:OWNER_FIREBASE_ID_TOKEN" } `
  -SkipHttpErrorCheck
```

Do not paste the token into chat, logs, reports, or repo files.
