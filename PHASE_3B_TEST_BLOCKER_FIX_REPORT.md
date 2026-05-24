# Phase 3B Test Blocker Fix Report

Date: 2026-05-25

## Root cause

`npm test` failed because `apps/api/test/phase2-kyc-product-moderation.e2e-spec.ts` was still using multiple ad hoc insecure test header UIDs after the Phase 3B global Firebase auth guard was added.

The test enabled `ALLOW_INSECURE_AUTH_HEADERS=true` under `NODE_ENV=test`, but `FirebaseAuthGuard` still requires each header UID to resolve through `USER_RESOLVER`. The Phase 2 fixture only resolved `admin_phase2` and `seller_user_phase2`, while later test cases used UIDs such as `seller_user_reject`, `seller_user_nmi`, and other `seller_user_*` values. Those unresolved UIDs correctly returned `401 Unauthorized`.

## Files changed

- `apps/api/test/phase2-kyc-product-moderation.e2e-spec.ts`

No production source code, Prisma schema, migration, Dockerfile, package file, lockfile, deployment config, or Cloud Run setting was changed.

## Contract decision for `POST /v1/sellers/register`

Chosen contract: Option B, authenticated seller onboarding.

Reason:

- The controller calls `getActorId(request)`.
- The service writes `ownerUserId` to the seller record.
- The service writes audit logs using the authenticated actor.
- Follow-up seller/profile/product flows resolve seller ownership from the authenticated actor.
- Making this endpoint public would create anonymous seller records without a trusted owner actor.

Therefore, `POST /v1/sellers/register` remains protected by the global auth guard.

## Security impact

Security posture is unchanged or stronger:

- `POST /v1/sellers/register` remains authenticated.
- `/v1/sellers/me/*` remains protected.
- `/v1/admin/qr/*` remains protected and rejects SELLER users.
- `GET /v1/verify/:token` remains public through the existing `@Public()` controller contract and e2e coverage.
- No admin or seller privilege is granted by the test fixture.
- No production insecure auth setting was changed.
- No secrets were printed or modified.

## Tests added/updated

Updated the Phase 2 e2e test fixture:

- `USER_RESOLVER` now resolves test UIDs matching `seller_user_*` as authenticated SELLER users.

Added explicit assertions:

- unauthenticated `POST /v1/sellers/register` returns `401`
- unauthenticated `GET /v1/sellers/me` returns `401`
- unauthenticated `POST /v1/sellers/me/kyc/submit` returns `401`
- unauthenticated `GET /v1/admin/qr/dashboard` returns `401`
- SELLER `GET /v1/admin/qr/dashboard` returns `403`
- authenticated `POST /v1/sellers/register` returns `201` and creates a DRAFT seller onboarding profile

Existing coverage retained:

- `apps/api/test/public-verify.e2e-spec.ts` verifies `GET /v1/verify/:code` is public and returns safe responses.
- `apps/api/test/auth-rbac.spec.ts` verifies `AdminGuard` rejects SELLER and allows OWNER/ADMIN.

## Verification results

| Gate | Command | Result |
| --- | --- | --- |
| Focused failing suite | `npx jest apps/api/test/phase2-kyc-product-moderation.e2e-spec.ts --runInBand` | PASS, 11 tests passed |
| Prisma generate | `npm run prisma:generate` | PASS |
| Build | `npm run build` | PASS |
| Full tests | `npm test` | PASS, 16 suites passed, 73 tests passed |

## Phase 3B backend deploy retry

Phase 3B backend deployment can be retried from the controlled deployment checklist.

Production actions still not performed in this fix:

- No production migration
- No OWNER bootstrap
- No ADMIN bootstrap
- No Cloud Run deploy
- No Cloud Run traffic change
- No frontend deploy
- No dependency upgrade
