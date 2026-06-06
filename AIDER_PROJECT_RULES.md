# AIDER PROJECT RULES — QRVerified by IVS

## Project role
This is QRVerified by IVS frontend / console repo.

## Core architecture rules
- Public verify flow must remain unauthenticated.
- Console/admin flow must remain protected by auth/RBAC.
- Do not bypass auth.
- Do not change API base URL unless explicitly requested.
- Do not introduce double `/v1` API path.
- Do not edit `.env`, service account files, private keys, or deployment secrets.
- Do not deploy production unless explicitly requested.
- For QR label/PDF export, preserve:
  - seller QR batch creation
  - public verification link
  - batch download/print flow
  - admin/seller separation

## Working rules
- First analyze root cause.
- Ask for missing context before broad edits.
- Do not edit code until user says IMPLEMENT.
- Prefer small, reviewable changes.
- After code changes, run build/test if available.
- Summarize changed files, test results, and remaining risk after implementation.
