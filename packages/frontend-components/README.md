# @ivs/frontend-components

React components for IVS Trust Platform integrations.

## VNPT eKYC

The supported seller flow is server-side VNPT orchestration:

1. Frontend calls `POST /v1/sellers/me/kyc/vnpt/session`.
2. Backend creates or records the provider session without exposing VNPT credentials.
3. Frontend redirects only when the backend returns a safe launch URL.
4. Frontend polls `GET /v1/sellers/me/kyc/status`.
5. Seller final approval remains a backend/admin decision.

The package does not submit raw OCR payloads, CCCD numbers, captured images, VNPT tokens, or full provider responses to `/v1/sellers/me/kyc/submit`.

```tsx
import { SellerKycOnboarding } from '@ivs/frontend-components';
import '@ivs/frontend-components/dist/vnpt-ekyc/styles.css';

<SellerKycOnboarding
  apiBaseURL="https://api.acfmart.vn"
  authToken={firebaseIdToken}
  onSuccess={(status) => {
    redirectToSellerDashboard(status);
  }}
/>
```

`VnptEkycComponent` is kept as a low-level experimental SDK wrapper only. Do not use it in production unless the official VNPT SDK-Web contract and asset hosting model are confirmed.
