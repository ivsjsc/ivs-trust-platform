# VNPT eKYC Frontend Integration

## Recommended Flow

Use `SellerKycOnboarding` for production seller onboarding. It mirrors the current ACFMart frontend pattern:

- `POST /v1/sellers/me/kyc/vnpt/session` to request a VNPT session.
- Redirect only if the backend returns `sdkUrl`, `redirectUrl`, or `launchUrl`.
- `GET /v1/sellers/me/kyc/status` to poll final seller status and latest VNPT session status.
- Never let the frontend mark a seller as approved.

This keeps VNPT credentials server-side and avoids storing raw OCR output, CCCD numbers, captured images, or full provider responses in the trust-platform database.

## Usage

```tsx
import { SellerKycOnboarding } from '@ivs/frontend-components';
import '@ivs/frontend-components/dist/vnpt-ekyc/styles.css';

export function SellerKycPage({ firebaseIdToken }: { firebaseIdToken: string }) {
  return (
    <SellerKycOnboarding
      apiBaseURL="https://api.acfmart.vn"
      authToken={firebaseIdToken}
      returnUrl={`${window.location.origin}/seller/kyc`}
      onSessionCreated={(session) => {
        showSessionRequestedToast(session.status);
      }}
      onSuccess={() => {
        window.location.assign('/seller/dashboard');
      }}
    />
  );
}
```

If your app already has an API client, use `KycApiService` directly:

```ts
const api = new KycApiService({
  baseURL: 'https://api.acfmart.vn',
  authHeaders: { Authorization: `Bearer ${firebaseIdToken}` }
});

await api.createVnptSession({ returnUrl: `${window.location.origin}/seller/kyc` });
const status = await api.getKycStatus();
```

## Low-Level SDK Wrapper

`VnptEkycComponent` exists for experiments with VNPT SDK-Web assets. Do not enable it in production until these are confirmed:

- Official SDK-Web document and callback contract.
- Asset hosting path for `ekyc-web-sdk-2.1.0.js` and `ekyc-web-sdk-2.1.0.css`.
- A backend endpoint that accepts only a redacted/minimal provider reference, not raw OCR or image data.

The wrapper does not log raw SDK callback payloads.

## Security Rules

- Do not expose `VNPT_EKYC_TOKEN_ID`, `VNPT_EKYC_TOKEN_KEY`, `VNPT_EKYC_ACCESS_TOKEN`, or internal keys in browser code.
- Do not send raw OCR payloads, CCCD numbers, image base64, liveness raw payloads, or full VNPT responses to `/v1/sellers/me/kyc/submit`.
- Do not persist SDK callback payloads in local storage, session storage, analytics, or logs.
- Treat `MANUAL_REVIEW` as "waiting for admin", not final approval.
