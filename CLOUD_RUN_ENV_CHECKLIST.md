# Cloud Run Environment Checklist

Service: `ivs-trust-api`

Project: `ecommerce-acf`

Region: `asia-southeast1`

Image: `asia-southeast1-docker.pkg.dev/ecommerce-acf/ivs-trust-platform/api:latest`

## Required For API Startup

Set these before deploying a production revision:

- `NODE_ENV=production`
- `DATABASE_URL`: PostgreSQL connection string for the production database.
- `QR_HMAC_KEYS`: JSON object string mapping key ids to secret values. Use `{"v1":"REPLACE_WITH_RANDOM_SECRET"}`, not `v1:secret`.
- `QR_HMAC_ACTIVE_KID`: active key id, for example `v1`. It must exist in `QR_HMAC_KEYS`.
- `QR_HMAC_ALGORITHM=HMAC-SHA256`: optional because this is the default, but setting it explicitly avoids ambiguity.

Firebase Admin must use one of these options:

- Application Default Credentials from the Cloud Run runtime service account.
- `FIREBASE_SERVICE_ACCOUNT_JSON` from Secret Manager.
- `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, and `FIREBASE_PROJECT_ID`.

## Optional Runtime Vars

- `REDIS_URL`: optional. If unset, verify rate limiting falls back to local memory and anti-clone automatic suspect marking is skipped.
- `FRONTEND_ORIGINS`: optional comma-separated list. If unset, CORS is not enabled.
- `RATE_LIMIT_WINDOW_SECONDS`, `RATE_LIMIT_MAX_REQUESTS`, `RATE_LIMIT_VERIFY_WINDOW_SECONDS`, `RATE_LIMIT_VERIFY_MAX_REQUESTS`: optional positive integers.
- `SCAN_FREQUENCY_WINDOW_SECONDS`, `SCAN_FREQUENCY_MAX_SCANS`, `ANTI_CLONE_WINDOW_SECONDS`, `ANTI_CLONE_MAX_SCANS_PER_WINDOW`: optional positive integers.
- `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`: present in `.env.example`, but the current API startup path does not read them. Do not treat them as fixing this Cloud Run startup failure unless JWT auth code is added.

Do not set `ALLOW_INSECURE_AUTH_HEADERS=true` in production.

## Set Required Env Vars

PowerShell example with placeholders only:

```powershell
gcloud run services update ivs-trust-api `
  --project ecommerce-acf `
  --region asia-southeast1 `
  --update-env-vars '^#^NODE_ENV=production#DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE?schema=public#QR_HMAC_KEYS={"v1":"REPLACE_WITH_RANDOM_SECRET"}#QR_HMAC_ACTIVE_KID=v1#QR_HMAC_ALGORITHM=HMAC-SHA256#FRONTEND_ORIGINS=https://qr.acfmart.vn,https://acfmart.vn,https://acfmart.store,https://acfmart.cloud,https://acfmart.online,https://qrverifiedbyivs.web.app,https://acfmart.web.app,https://acfmartstore.web.app,https://acfmartcloud.web.app,https://acfmartonline.web.app'
```

If using Redis:

```powershell
gcloud run services update ivs-trust-api `
  --project ecommerce-acf `
  --region asia-southeast1 `
  --update-env-vars 'REDIS_URL=redis://HOST:6379'
```

If using individual Firebase Admin credentials:

```powershell
gcloud run services update ivs-trust-api `
  --project ecommerce-acf `
  --region asia-southeast1 `
  --update-env-vars '^#^FIREBASE_PROJECT_ID=ecommerce-acf#FIREBASE_CLIENT_EMAIL=firebase-adminsdk-REPLACE@ecommerce-acf.iam.gserviceaccount.com#FIREBASE_PRIVATE_KEY=-----BEGIN PRIVATE KEY-----\nREPLACE\n-----END PRIVATE KEY-----\n'
```

Preferred Secret Manager option for service account JSON:

```powershell
gcloud secrets create ivs-firebase-service-account `
  --project ecommerce-acf `
  --replication-policy automatic `
  --data-file .\firebase-service-account.json

gcloud run services update ivs-trust-api `
  --project ecommerce-acf `
  --region asia-southeast1 `
  --update-secrets FIREBASE_SERVICE_ACCOUNT_JSON=ivs-firebase-service-account:latest
```

## Local Container Smoke Test

The production image needs real production env vars. For a local container-only listener test, use temporary local values and skip external services:

```powershell
docker build -f apps/api/Dockerfile -t ivs-api-local .

docker run --rm -p 8080:8080 `
  -e PORT=8080 `
  -e SKIP_PRISMA_CONNECT=true `
  -e USE_IN_MEMORY_REPOSITORIES=true `
  -e RATE_LIMIT_DISABLED=true `
  -e 'QR_HMAC_KEYS={"v1":"localtestsecret"}' `
  -e QR_HMAC_ACTIVE_KID=v1 `
  ivs-api-local
```

Then verify:

```powershell
Invoke-WebRequest http://localhost:8080/health
```

## Build And Deploy Sequence

After local Docker startup succeeds:

```powershell
gcloud builds submit `
  --project ecommerce-acf `
  --config cloudbuild.yaml `
  .
```

Deploy the image to Cloud Run:

```powershell
gcloud run deploy ivs-trust-api `
  --project ecommerce-acf `
  --region asia-southeast1 `
  --platform managed `
  --image asia-southeast1-docker.pkg.dev/ecommerce-acf/ivs-trust-platform/api:latest `
  --allow-unauthenticated
```

Check the revision and logs:

```powershell
gcloud run services describe ivs-trust-api `
  --project ecommerce-acf `
  --region asia-southeast1

gcloud run services logs read ivs-trust-api `
  --project ecommerce-acf `
  --region asia-southeast1 `
  --limit 100
```
