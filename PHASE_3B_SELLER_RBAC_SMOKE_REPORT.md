# Phase 3B Seller RBAC Smoke Report

Date/time: 2026-05-25 13:05 Asia/Saigon

Production API: `https://api.acfmart.vn`

Backend revision in scope: `ivs-trust-platform-api-00003-wok`

## Scope

Goal: prepare a controlled production SELLER smoke identity and verify later that a SELLER Firebase ID token receives HTTP 403 from:

`GET https://api.acfmart.vn/v1/admin/qr/dashboard`

No public verify call was made because `/v1/verify/:publicCode` writes scan logs.

## Phase A - Safe Target Reconfirmation

Git/main status:

- Branch: `main`
- Latest main commit: `d97bd8d feat(api): add idempotent smoke seller bootstrap (#4)`
- Script present: `prisma/seed-smoke-seller.ts`

Firebase Auth user:

| Field | Result |
| --- | --- |
| Email | `ivscorp.vn@gmail.com` |
| Firebase UID suffix | `f1rXx1` |
| UID suffix matched prior dry-run | YES |
| Disabled | `false` |
| Email verified | `false` |
| Email verified accepted for smoke | YES, account can log in |

Immediate production dry-run before real bootstrap:

| Field | Result |
| --- | --- |
| Mode | `DRY_RUN` |
| Status | PASS |
| Email/UID conflict | NO |
| Target has OWNER/ADMIN | NO |
| Seller linkage ambiguous | NO |
| Production DB mutated by dry-run | NO |

Dry-run intended operations:

- create ACTIVE platform user linked to Firebase UID
- assign SELLER role only
- create ACTIVE smoke seller linked to target user
- create seller profile and audit log after seller creation

## Phase B - Real Bootstrap

Real bootstrap was run once through the approved script only:

`prisma/seed-smoke-seller.ts`

Environment:

- `SMOKE_SELLER_EMAIL=ivscorp.vn@gmail.com`
- `SMOKE_SELLER_FIREBASE_UID=<resolved Firebase UID ending f1rXx1>`
- `SMOKE_SELLER_DISPLAY_NAME="IVS Corp Smoke Seller"`
- `SMOKE_SELLER_DRY_RUN=false`

Script result:

| Field | Result |
| --- | --- |
| Mode | `REAL_RUN` |
| Status | APPLIED |
| Audit log | CREATED |
| OWNER assigned | NO |
| ADMIN assigned | NO |
| Insecure auth headers used | NO |

Applied operations:

- created ACTIVE platform user linked to Firebase UID
- assigned SELLER role only
- created ACTIVE smoke seller linked to target user
- created smoke seller profile
- wrote smoke seller bootstrap audit log

Post-bootstrap read-only verification:

| Check | Result |
| --- | --- |
| User exists | YES |
| Firebase UID set | YES |
| User status | `ACTIVE` |
| Roles | `SELLER` only |
| SELLER role assigned | YES |
| OWNER role absent | YES |
| ADMIN role absent | YES |
| Smoke seller status | `ACTIVE` |
| Seller profile exists | YES |
| Bootstrap audit log exists | YES |
| Safe for SELLER RBAC smoke | YES |

Duplicate checks:

| Check | Count |
| --- | ---: |
| Users by email | 1 |
| Users by Firebase UID | 1 |
| Smoke sellers | 1 |
| SELLER role rows for user | 1 |
| Seller profiles for seller | 1 |
| Bootstrap audit logs for seller | 1 |

## Phase C - SELLER Admin RBAC Smoke

Admin API token smoke result: PASS

Method: real browser session at `https://qr.acfmart.vn/console` using `ivscorp.vn@gmail.com`. The UI blocked console access as expected because the current frontend role is `vendor`, not OWNER/ADMIN.

A temporary local-only browser automation bridge read the Firebase browser session token in memory and called the production admin endpoint from the browser context. The bridge returned only sanitized HTTP status, response summary, and whether the Authorization header existed. No token was printed or written to disk.

Browser UI access check:

| Check | Result |
| --- | --- |
| Login account | `ivscorp.vn@gmail.com` |
| Firebase UID suffix | `f1rXx1` |
| Console UI blocked | YES |
| Frontend role shown | `vendor` |
| Expected UI behavior preserved | YES |

| Endpoint | Auth | Expected | Actual HTTP status | Status |
| --- | --- | --- | --- | --- |
| `GET /v1/admin/qr/dashboard` | SELLER Firebase ID token | 403 | 403 | PASS |
| `GET /v1/sellers/me` | SELLER Firebase ID token | optional 200/profile | NOT RUN | NOT RUN |

The optional seller-safe endpoint was not called to avoid adding extra production audit writes.

Response body summary:

- Type: JSON
- Keys: `message`, `error`, `statusCode`
- `statusCode`: 403
- `error`: `Forbidden`
- `message`: `OWNER or ADMIN role required`
- Authorization header existed: YES

## Secret And Mutation Handling

| Item | Result |
| --- | --- |
| Firebase ID token printed | NO |
| Firebase ID token written to disk | NO |
| Firebase refresh token printed | NO |
| Firebase custom token printed | NO |
| Firebase custom token written to disk | NO |
| DB URL/password printed | NO |
| Private key/service account JSON printed | NO |
| Insecure auth headers used | NO |
| Production DB mutated | YES, approved bootstrap script only |
| Production DB mutated during browser-token smoke | NO |
| Manual production DB edit | NO |
| Cloud Run changed | NO |
| Backend deploy run | NO |
| Frontend deploy run | NO |
| Migration run | NO |
| Public admin registration created | NO |
| Seller registration made public | NO |

## Final Status

SELLER RBAC smoke: PASS

SELLER smoke identity bootstrap: PASS

SELLER admin API RBAC smoke: PASS

Production RBAC verdict for SELLER admin API: PASS

Final backend production RBAC verdict: GO

Closure evidence:

- `GET /v1/admin/qr/dashboard` with a SELLER Firebase token returned HTTP 403.
- Response message: `OWNER or ADMIN role required`.

## Recommendation

GO. Production RBAC is confirmed for this negative SELLER smoke: the prepared SELLER identity is active, Firebase-linked, has exactly the `SELLER` role, has no OWNER/ADMIN role, and receives HTTP 403 from the QRVerified admin dashboard API.
