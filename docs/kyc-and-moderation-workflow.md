# KYC And Moderation Workflow

## Seller KYC Lifecycle

Seller KYC statuses:

`DRAFT -> SUBMITTED -> AUTO_CHECKING -> MANUAL_REVIEW -> APPROVED`

Other states:

- `NEED_MORE_INFO`
- `REJECTED`
- `SUSPENDED`
- `EXPIRED`

Seller registration creates the seller, profile, and initial KYC case. KYC submission stores document metadata only, starts mock eKYC, stores redacted provider output, and moves the case to manual review or need-more-info.

Admin KYC actions are guarded by the admin placeholder and write audit logs for approve, reject, request-more-info, and suspend.

## eKYC Adapter

Phase 2 uses:

- `EKycProvider`
- `MockEKycProvider`
- `EKycResult`

The mock result includes `verified`, `riskScore`, `checks`, `providerReference`, and redacted `rawResponse`.

Future providers must stay behind the same adapter boundary:

- VNeID provider
- CCCD chip extraction provider
- Face matching provider
- Business registry provider

No real identity provider is integrated in Phase 2.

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
