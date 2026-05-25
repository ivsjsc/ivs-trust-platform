# Phase 3B Seller RBAC Smoke Report

Date/time: 2026-05-25 11:48 Asia/Saigon

Production API: `https://api.acfmart.vn`

Backend revision in scope: `ivs-trust-platform-api-00003-wok`

## Scope

Goal: verify that a production SELLER Firebase ID token receives HTTP 403 from:

`GET https://api.acfmart.vn/v1/admin/qr/dashboard`

Critical constraints followed:

- Backend deploy: NO
- Frontend deploy: NO
- Migration: NO
- Cloud Run change: NO
- Insecure auth headers used: NO
- Public admin registration created: NO
- SELLER admin permissions granted: NO

## Phase A - Seller Identity Discovery

Method: read-only production database inspection through Secret Manager `DATABASE_URL`, local Cloud SQL Auth Proxy, and Prisma read queries. No database URL, password, service account JSON, private key, token, or full private profile was printed.

Discovery result: NOT FOUND

Candidate criteria checked:

- Firebase UID present
- `SELLER` role assigned
- no `OWNER` or `ADMIN` role
- active platform user
- active seller record
- seller profile exists

Redacted candidate report:

| Redacted email | Firebase UID suffix | Seller profile status | Usable for smoke test |
| --- | --- | --- | --- |
| none | none | none | NO |

Aggregate non-PII findings:

| Check | Result |
| --- | --- |
| Firebase-linked platform users | 1 |
| SELLER role assignments | 0 |
| Firebase-linked SELLER role assignments | 0 |
| Active sellers | 0 |
| Seller profiles | 0 |

Firebase Auth enabled-user check: NOT RUN because there was no Firebase-linked SELLER candidate to check.

## Phase B - Smoke Test

SELLER token smoke: NOT RUN

Reason: no suitable production SELLER identity/token exists. Running the admin RBAC smoke would require creating or linking a SELLER identity, which was not approved in this task.

| Endpoint | Auth | Expected | Actual HTTP status | Status |
| --- | --- | --- | --- | --- |
| `GET /v1/admin/qr/dashboard` | SELLER Firebase ID token | 403 | NOT RUN | NOT RUN |
| `GET /v1/verify/not-a-known-token` | none | 200 `INVALID` | NOT RUN | NOT RUN |

Public verify was not re-run because Phase B was blocked before token smoke, and the verify endpoint records scan logs as part of normal production behavior.

## Secret And Mutation Handling

| Item | Result |
| --- | --- |
| Firebase ID tokens printed | NO |
| Firebase refresh tokens printed | NO |
| Firebase custom tokens printed | NO |
| DB URLs/passwords printed | NO |
| Private keys/service account JSON printed | NO |
| Tokens written to disk | NO |
| Production database mutated | NO |
| Production API called with insecure headers | NO |
| Cloud Run service/job/revision changed | NO |

## Final Status

SELLER RBAC smoke result: NOT RUN

Production RBAC verdict: INCONCLUSIVE for SELLER because no safe production SELLER identity currently exists.

## Recommendation

Next step: create or identify a controlled SELLER identity through an approved safe path, then rerun the smoke.

Preferred safe paths:

1. Use the existing authenticated seller onboarding flow if a real production seller login is available and already maps to a platform user.
2. If a dedicated smoke identity is needed, add or approve an idempotent audited bootstrap script that creates or links exactly one test SELLER user, assigns only the `SELLER` role, creates an active seller profile, and records an audit trail.

Do not manually edit production DB records, do not grant OWNER/ADMIN, and do not add public admin or seller registration to unblock this test.
