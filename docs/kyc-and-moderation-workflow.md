# KYC And Moderation Workflow

## Seller KYC Lifecycle

Seller KYC statuses:

`DRAFT -> SUBMITTED -> AUTO_CHECKING -> MANUAL_REVIEW -> APPROVED`

Other states:

- `NEED_MORE_INFO`
- `REJECTED`
- `SUSPENDED`
- `EXPIRED`

Seller registration creates the seller, profile, and initial KYC case. The legacy `POST /v1/sellers/me/kyc/submit` flow stores document metadata only and uses the mock eKYC provider unless VNPT is explicitly enabled.

VNPT flow:

1. Seller calls `POST /v1/sellers/me/kyc/vnpt/session`.
2. Backend creates an IVS internal orchestration record only. The uploaded official VNPT API document does not define `/auth/token`, `/sessions`, SDK-Web redirect URLs, or webhook callbacks.
3. Backend returns `sessionId`, `sdkAvailable=false`, an unavailable reason, and internal KYC status. Seller Center must not redirect to VNPT until a separate VNPT SDK-Web document is implemented.
4. Server-side API flow can be implemented later using the official VNPT image/OCR/face endpoints when frontend/backend image payload contracts are available.

Official VNPT API config uses `VNPT_EKYC_API_BASE_URL=https://api.idg.vnpt.vn` plus `VNPT_EKYC_ACCESS_TOKEN`, `VNPT_EKYC_TOKEN_ID`, and `VNPT_EKYC_TOKEN_KEY`. Calls to official VNPT API endpoints must send `Authorization: Bearer <access token>`, `Token-id`, and `Token-key`. `VNPT_EKYC_PUBLIC_KEY_CA`, Token id, Token key, access token, and webhook secret must stay server-side.

VNPT technical failures are stored under `seller_kyc_cases.metadata.vnpt` and exposed to sellers only as high-level provider status/timestamps. Technical failures never convert a seller into `APPROVED` or `REJECTED`.

Admin KYC actions are guarded by the admin placeholder and write audit logs for approve, reject, request-more-info, and suspend.

## eKYC Adapter

Phase 2 originally used:

- `EKycProvider`
- `MockEKycProvider`
- `EKycResult`

The mock result includes `verified`, `riskScore`, `checks`, `providerReference`, and redacted `rawResponse`.

Current adapter boundary supports:

- `MockEKycProvider` when `VNPT_EKYC_ENABLED=false`.
- `VnptEKycProvider` when `VNPT_EKYC_ENABLED=true`.
- Official VNPT API auth headers with server-side access token, Token id, and Token key.
- IVS internal session orchestration that marks SDK-Web unavailable until a separate VNPT SDK-Web document is implemented.
- VNPT-like result normalization with redacted raw provider output for internal/testing webhook handling.

Future providers must stay behind the same adapter boundary:

- VNeID provider
- CCCD chip extraction provider
- Face matching provider
- Business registry provider

No VNPT secret, raw biometric payload, or raw provider response is exposed to seller-facing APIs.

## Product Moderation Lifecycle

Product statuses:

`DRAFT -> SUBMITTED -> AI_REVIEWING -> MODERATOR_REVIEWING -> EXPERT_REVIEWING -> APPROVED`

Other states:

- `REJECTED`
- `NEED_MORE_INFO`
- `LOCKED`
- `ARCHIVED`

After seller submission, the system opens a moderation case and creates the required steps:

1. Aivy AI screening
2. Moderator review
3. ACF Expert review

The workflow cannot skip AI screening. Moderator review requires AI completion. Expert review requires moderator approval. Product becomes `APPROVED` only after expert approval.

## Aivy AI Adapter

Phase 2 uses:

- `AivyAiModerationProvider`
- `MockAivyAiModerationProvider`
- `AiModerationResult`

The mock screening checks product title, description, category, image metadata, document metadata, policy flags, and risk score. It stores only redacted raw provider output.

No real AI provider is integrated in Phase 2.
