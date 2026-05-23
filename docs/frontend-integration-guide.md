# Frontend Integration Guide

## Domains

- `qr.acfmart.vn` maps to `qrverifiedbyivs.web.app`
- `acfmart.vn` maps to `acfmart.web.app`
- `acfmart.store` maps to `acfmartstore.web.app`
- `acfmart.cloud` maps to `acfmartcloud.web.app`
- `acfmart.online` maps to `acfmartonline.web.app`
- `api.acfmart.vn` is the backend API domain

## API Base URL

Production frontend clients should use:

```text
https://api.acfmart.vn
```

The backend exposes this in environment configuration as `API_PUBLIC_BASE_URL`.

## CORS Origins

The API reads comma-separated allowed origins from `FRONTEND_ORIGINS`.

Required origins:

```text
https://qr.acfmart.vn
https://acfmart.vn
https://acfmart.store
https://acfmart.cloud
https://acfmart.online
https://qrverifiedbyivs.web.app
https://acfmart.web.app
https://acfmartstore.web.app
https://acfmartcloud.web.app
https://acfmartonline.web.app
```

## QR Safety

Frontend clients receive only safe QR display and verification fields. The API must not expose QR token material, HMAC metadata, product hashes, or raw operational secrets.
