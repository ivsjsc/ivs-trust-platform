# @ivs/frontend-components

VNPT eKYC SDK Web integration components for IVS Trust Platform seller onboarding.

## Features

- 🎯 **Complete KYC Flow**: Document verification + face liveness check
- 🚀 **React Components**: Ready-to-use components with TypeScript support
- 🔒 **Secure**: Automatic submission to backend KYC endpoints
- 🎨 **Customizable**: Full control over UI styling and SDK configuration
- 📱 **Responsive**: Mobile-friendly design
- 🇻🇳 **Vietnamese Support**: Built-in language and document type support

## Quick Start

```tsx
import { SellerKycOnboarding } from '@ivs/frontend-components';

<SellerKycOnboarding
  apiBaseURL="https://api.acfmart.vn"
  authToken={userToken}
  onSuccess={() => console.log('KYC submitted!')}
  onError={(error) => console.error('KYC failed', error)}
/>
```

## Installation

```bash
npm install @ivs/frontend-components
```

## Documentation

See [INTEGRATION_GUIDE.md](./src/vnpt-ekyc/INTEGRATION_GUIDE.md) for complete documentation.

## Components

### SellerKycOnboarding

Complete seller KYC onboarding flow with introduction, eKYC execution, submission, and result states.

### VnptEkycComponent

Low-level VNPT eKYC SDK wrapper for custom integration flows.

### KycApiService

Service class for communicating with backend KYC endpoints.

## Supported Documents

- National ID (CCCD/CMND)
- Passport
- Driver License
- Military ID

## Tech Stack

- React 18+
- TypeScript
- VNPT eKYC SDK Web 2.1.0

## License

Private - IVS Trust Platform
