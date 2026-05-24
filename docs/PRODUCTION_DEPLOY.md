# Production Deployment Guide

## Cloud Run Service

- **Service name**: `ivs-trust-api`
- **Project**: `ecommerce-acf`
- **Region**: `asia-southeast1`
- **Image**: Built from `apps/api/Dockerfile`
- **Port**: `3000`
- **Min instances**: `0` (scale to zero)
- **Max instances**: `10`
- **Memory**: `512Mi`
- **CPU**: `1`

## Required Environment Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `NODE_ENV` | Must be `production` | `production` |
| `PORT` | Container port | `3000` |
| `DATABASE_URL` | Cloud SQL PostgreSQL connection | `postgresql://user:pass@/ivs_trust_platform?host=/cloudsql/project:region:instance` |
| `REDIS_URL` | Memorystore Redis | `redis://10.0.0.x:6379` |
| `FRONTEND_ORIGINS` | CORS allowed origins | `https://qr.acfmart.vn,https://acfmart.vn,...` |
| `JWT_ACCESS_SECRET` | JWT signing secret | (from Secret Manager) |
| `JWT_REFRESH_SECRET` | JWT refresh secret | (from Secret Manager) |
| `QR_HMAC_KEYS` | HMAC key ring JSON | `{"v1":"..."}` |
| `QR_HMAC_ACTIVE_KID` | Active HMAC key ID | `v1` |
| `FIREBASE_PROJECT_ID` | Firebase project (or use ADC) | `ecommerce-acf` |
| `ALLOW_INSECURE_AUTH_HEADERS` | **Must be `false`** in production | `false` |

### Firebase Admin Credential Strategy

On Cloud Run with ADC (recommended):
- Assign the Cloud Run service account the `Firebase Admin SDK Administrator Service Agent` role.
- No additional env vars needed — `firebase-admin` uses ADC automatically.

Alternatively, set `FIREBASE_SERVICE_ACCOUNT_JSON` with the full JSON key.

## Deployment Steps

### 1. Database Migration (separate step)

```bash
# Backup production DB first
pg_dump -h <host> -U <user> -d ivs_trust_platform > backup_$(date +%Y%m%d).sql

# Apply migration
DATABASE_URL=<production-url> npx prisma migrate deploy
```

### 2. Seed Roles and Bootstrap Owner

```bash
DATABASE_URL=<production-url> \
BOOTSTRAP_OWNER_FIREBASE_UID=<owner-firebase-uid> \
BOOTSTRAP_OWNER_EMAIL=info@acfmart.vn \
BOOTSTRAP_OWNER_NAME="IVS Platform Owner" \
npx tsx prisma/seed-bootstrap.ts
```

### 3. Build and Deploy

```bash
# Build image
docker build -f apps/api/Dockerfile -t asia-southeast1-docker.pkg.dev/ecommerce-acf/ivs-trust/api:latest .

# Push to Artifact Registry
docker push asia-southeast1-docker.pkg.dev/ecommerce-acf/ivs-trust/api:latest

# Deploy to Cloud Run
gcloud run deploy ivs-trust-api \
  --image=asia-southeast1-docker.pkg.dev/ecommerce-acf/ivs-trust/api:latest \
  --region=asia-southeast1 \
  --platform=managed \
  --port=3000 \
  --memory=512Mi \
  --min-instances=0 \
  --max-instances=10 \
  --set-env-vars="NODE_ENV=production,PORT=3000,ALLOW_INSECURE_AUTH_HEADERS=false" \
  --set-secrets="DATABASE_URL=ivs-trust-db-url:latest,REDIS_URL=ivs-trust-redis-url:latest,JWT_ACCESS_SECRET=ivs-trust-jwt-access:latest,JWT_REFRESH_SECRET=ivs-trust-jwt-refresh:latest,QR_HMAC_KEYS=ivs-trust-hmac-keys:latest" \
  --allow-unauthenticated
```

### 4. Smoke Tests

```bash
# Health check
curl https://api.acfmart.vn/health

# Public verify (no auth required)
curl https://api.acfmart.vn/v1/verify/not-a-known-token

# Admin without token → 401
curl -s -o /dev/null -w "%{http_code}" https://api.acfmart.vn/v1/admin/qr/dashboard

# Admin with valid OWNER token → 200
curl -H "Authorization: Bearer <owner-firebase-id-token>" https://api.acfmart.vn/v1/admin/qr/dashboard
```

## Rollback

```bash
# Revert to previous Cloud Run revision
gcloud run services update-traffic ivs-trust-api --to-revisions=<previous-revision>=100 --region=asia-southeast1

# Revert migration (if needed)
DATABASE_URL=<production-url> psql -c "DELETE FROM _prisma_migrations WHERE migration_name = '20260524173000_phase_8_admin_qr_auth_alert_resolution';"
# Then manually: DROP INDEX, DROP COLUMN, DROP TYPE as needed
```
