# ADMIN Bootstrap Execution Report

## Scope

- Validated the explicit ADMIN bootstrap path for the target admin identity.
- Executed dry-run and real-run only against the local Docker PostgreSQL database.
- Verified idempotency and database state after the local real-run.
- Did not deploy, run migrations, change Cloud Run, or mutate production.

Target identifiers are redacted in this report:

- Admin email: `n.***3@g***l.com`
- Firebase UID suffix: `V2mlj1`

## Environment Checked

- Classification: local
- `DATABASE_URL` source: local `.env`, loaded without printing the value
- Database host: `localhost`
- Database port: `15432`
- Database name: `ivs_trust_platform`
- Redis host: `localhost`
- Redis port: `16379`
- Initial Docker state: Docker engine was not running
- Action taken: started Docker Desktop, then started only local `postgres` and `redis` via Docker Compose
- Final local service state: PostgreSQL and Redis reachable

Production was not targeted or mutated.

## Implementation Confirmed

- Dry-run defaults to enabled.
- Real-run requires `PROJECT_ADMIN_DRY_RUN=false`.
- Real-run also requires `PROJECT_ADMIN_BOOTSTRAP_CONFIRM=APPLY_PROJECT_ADMIN_BOOTSTRAP`.
- OWNER identities are always refused.
- Inactive users are refused.
- Conflicting email/Firebase UID mappings are refused.
- Existing non-ADMIN roles require `PROJECT_ADMIN_APPROVE_UNEXPECTED_ROLES=true`.
- Only the `ADMIN` role is granted.
- `PROJECT_ADMIN_BOOTSTRAP` audit log is written when the Prisma `auditLog` model/table is available.
- Console output redacts the email and prints only the Firebase UID suffix.

## Commands Run

Sensitive values are redacted below; the actual target values were the values provided in the task.

```powershell
npm run prisma:generate
npm run build
npm test -- --runTestsByPath prisma/project-admin-bootstrap.spec.ts
```

Initial dry-run attempt, before local Docker services were available:

```powershell
$env:PROJECT_ADMIN_EMAIL="<target-admin-email>"
$env:PROJECT_ADMIN_FIREBASE_UID="<target-admin-firebase-uid>"
$env:PROJECT_ADMIN_DRY_RUN="true"
npm run bootstrap:project-admin
```

Local Docker startup:

```powershell
docker compose up -d postgres redis
```

Dry-run after confirming local `DATABASE_URL` and loading it from `.env` without printing:

```powershell
$env:DATABASE_URL=<loaded from local .env without printing>
$env:PROJECT_ADMIN_EMAIL="<target-admin-email>"
$env:PROJECT_ADMIN_FIREBASE_UID="<target-admin-firebase-uid>"
$env:PROJECT_ADMIN_DRY_RUN="true"
npm run bootstrap:project-admin
```

Real-run once against local database:

```powershell
$env:DATABASE_URL=<loaded from local .env without printing>
$env:PROJECT_ADMIN_EMAIL="<target-admin-email>"
$env:PROJECT_ADMIN_FIREBASE_UID="<target-admin-firebase-uid>"
$env:PROJECT_ADMIN_DRY_RUN="false"
$env:PROJECT_ADMIN_BOOTSTRAP_CONFIRM="APPLY_PROJECT_ADMIN_BOOTSTRAP"
npm run bootstrap:project-admin
```

Idempotency run against local database:

```powershell
$env:DATABASE_URL=<loaded from local .env without printing>
$env:PROJECT_ADMIN_EMAIL="<target-admin-email>"
$env:PROJECT_ADMIN_FIREBASE_UID="<target-admin-firebase-uid>"
$env:PROJECT_ADMIN_DRY_RUN="false"
$env:PROJECT_ADMIN_BOOTSTRAP_CONFIRM="APPLY_PROJECT_ADMIN_BOOTSTRAP"
npm run bootstrap:project-admin
```

Read-only database verification was performed with Prisma and redacted output.

## Results

- `npm run prisma:generate`: passed.
- `npm run build`: passed.
- `npm test -- --runTestsByPath prisma/project-admin-bootstrap.spec.ts`: passed, 6 tests passed.
- Initial dry-run before local DB was reachable: failed safely with generic non-secret error output.
- Dry-run after local DB was reachable: passed.
- Real-run: executed locally and returned `APPLIED`.
- Idempotency run: executed locally and returned `NOOP`.

## Dry-Run Result

Passed after local Postgres was reachable.

Planned operations:

- create `ADMIN` role definition
- create ACTIVE platform user linked to Firebase UID
- assign `ADMIN` role only
- write project admin bootstrap audit log

Safety checks reported:

- required email and Firebase UID provided
- email and Firebase UID mapping is unique
- target user has no OWNER or unexpected roles
- dry-run mode skipped all writes

## Real-Run Result

Executed once against the local Docker PostgreSQL database.

Result:

- status: `APPLIED`
- audit log: `CREATED`
- no OWNER grant
- no unexpected-role approval was used

## Idempotency Result

Executed the same real-run command a second time against local Docker PostgreSQL.

Result:

- status: `NOOP`
- audit log: `EXISTS`
- operations: `no changes required`
- no duplicate ADMIN assignment
- no OWNER grant

## Database Verification Result

Read-only Prisma verification result:

- Target user match count: 1
- Target user exists: yes
- Email redacted: `n.***3@g***l.com`
- Firebase UID bound correctly: yes
- Firebase UID suffix: `V2mlj1`
- User status: `ACTIVE`
- Roles: `ADMIN`
- Has ADMIN: yes
- Has OWNER: no
- ADMIN user-role assignment count: 1

ADMIN was actually granted in the local Docker PostgreSQL database only.

## Audit Log Verification Result

- `PROJECT_ADMIN_BOOTSTRAP` audit log count for the local target user: 1
- Audit table/model was available locally.

## RBAC Smoke Test Result

Runtime RBAC smoke was attempted, but the local API did not start.

Blocker:

- Nest dependency resolution failed in `SellersService`.
- Error summary: `Nest can't resolve dependencies of the SellersService (?, Symbol(AUDIT_LOGGER), EKYC_PROVIDER)`.
- This appears unrelated to the ADMIN bootstrap path, so it was not patched.

Additional note:

- No active SELLER-only user was present in the local database, so a runtime seller-denial check would also require an existing seller identity or an approved local test seed.
- Existing unit tests already cover `AdminGuard` rejecting `SELLER`, allowing `ADMIN`, allowing `OWNER`, and public verify metadata.

## Files Changed

- `.env.example`
- `package.json`
- `prisma/project-admin-bootstrap.ts`
- `prisma/seed-project-admin.ts`
- `prisma/project-admin-bootstrap.spec.ts`
- `ADMIN_BOOTSTRAP_REPORT.md`
- `ADMIN_BOOTSTRAP_EXECUTION_REPORT.md`

## Files Intentionally Not Touched

- `PHASE_3B_BACKEND_PRODUCTION_DEPLOY_REPORT.md`
- `PHASE_3B_SELLER_RBAC_SMOKE_REPORT.md`
- `QRVERIFIED_CONSOLE_HOTFIX_REPORT.md`

## Production Status

Production was not mutated.

No production migration was run. No deployment was performed. No Cloud Run setting was changed. No production bootstrap command was executed.

## Next Recommended Production Step

1. Back up the production database.
2. Confirm production `DATABASE_URL` privately without printing it.
3. Run dry-run against production.
4. Review dry-run output.
5. Run real-run once only if approved.
6. Perform admin, seller, and public verify smoke tests.
