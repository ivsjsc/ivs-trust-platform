# ADMIN Bootstrap Report

## Scope

- Added a separate safe ADMIN bootstrap path for `PROJECT_ADMIN_EMAIL` / `PROJECT_ADMIN_FIREBASE_UID`.
- The path is dry-run by default and requires an explicit confirmation token before any real mutation.
- No deployment, production mutation, migration, or Cloud Run change was performed.

## Safety Behavior

- Refuses when target email and Firebase UID resolve to different users.
- Refuses when the target email is already bound to another Firebase UID.
- Refuses when the target Firebase UID is already bound to another email.
- Refuses inactive users instead of reactivating implicitly.
- Refuses OWNER identities always.
- Refuses existing non-ADMIN roles unless `PROJECT_ADMIN_APPROVE_UNEXPECTED_ROLES=true`.
- Grants only the ADMIN role and never grants or updates OWNER.
- Writes `PROJECT_ADMIN_BOOTSTRAP` to `audit_logs` when the table is available through Prisma.
- Console output redacts email and prints only the Firebase UID suffix.

## Dry-Run Command

Run this in PowerShell with `DATABASE_URL` already loaded from the intended environment. Do not paste or print the database URL.
Target identifiers are redacted below; use the approved target values privately.

```powershell
$env:PROJECT_ADMIN_EMAIL="<target-admin-email>"
$env:PROJECT_ADMIN_FIREBASE_UID="<target-admin-firebase-uid>"
$env:PROJECT_ADMIN_DRY_RUN="true"
npm run bootstrap:project-admin
```

Because dry-run is the default, this equivalent command is also safe:

```powershell
$env:PROJECT_ADMIN_EMAIL="<target-admin-email>"
$env:PROJECT_ADMIN_FIREBASE_UID="<target-admin-firebase-uid>"
npm run bootstrap:project-admin
```

## Real-Run Command

Do not run this against production until approved. Run it only after reviewing the dry-run output for the same `DATABASE_URL`.

```powershell
$env:PROJECT_ADMIN_EMAIL="<target-admin-email>"
$env:PROJECT_ADMIN_FIREBASE_UID="<target-admin-firebase-uid>"
$env:PROJECT_ADMIN_DRY_RUN="false"
$env:PROJECT_ADMIN_BOOTSTRAP_CONFIRM="APPLY_PROJECT_ADMIN_BOOTSTRAP"
npm run bootstrap:project-admin
```

If the target already has non-ADMIN roles and that is intentionally approved, add this line before the real run:

```powershell
$env:PROJECT_ADMIN_APPROVE_UNEXPECTED_ROLES="true"
```
