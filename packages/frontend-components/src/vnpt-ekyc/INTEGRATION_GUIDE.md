# VNPT eKYC SDK Web - React Integration Guide

## Overview

This package provides React components and services for integrating VNPT eKYC SDK Web into your seller onboarding flow. It handles document verification, face liveness checks, and automatic submission to your backend KYC endpoints.

## Package Structure

```
packages/frontend-components/src/vnpt-ekyc/
├── types.ts                    # TypeScript type definitions
├── VnptEkycComponent.tsx       # Core SDK wrapper component
├── SellerKycOnboarding.tsx     # Complete onboarding flow component
├── KycApiService.ts            # Backend API service
└── index.ts                    # Public exports
```

## Installation

### 1. Install Dependencies

```bash
npm install react@^18.2.0 react-dom@^18.2.0
npm install --save-dev @types/react@^18.2.0 @types/react-dom@^18.2.0
```

### 2. Build the Package

```bash
cd packages/frontend-components
npm install
npm run build
```

### 3. Add to Your Frontend App

In your React/Next.js app's `package.json`:

```json
{
  "dependencies": {
    "@ivs/frontend-components": "file:../packages/frontend-components"
  }
}
```

Then run:

```bash
npm install
```

## Quick Start

### Option 1: Use Complete Onboarding Flow (Recommended)

```tsx
import { SellerKycOnboarding } from '@ivs/frontend-components';

function SellerRegistrationPage() {
  return (
    <SellerKycOnboarding
      apiBaseURL="https://api.acfmart.vn"
      authToken={userAuthToken}
      vnptConfig={{
        LANGUAGE: 'vi',
        TYPE_DOCUMENT: 99,  // Show all document types
        CHECK_LIVENESS_CARD: true,
        CHECK_LIVENESS_FACE: true,
        COMPARE_FACE: true
      }}
      onSuccess={(kycResult) => {
        console.log('KYC submitted:', kycResult);
        // Redirect to dashboard
      }}
      onError={(error) => {
        console.error('KYC failed:', error);
        // Show error message
      }}
    />
  );
}
```

### Option 2: Use Component Directly (Custom Flow)

```tsx
import { VnptEkycComponent, VnptEkycResult, KycApiService } from '@ivs/frontend-components';

function CustomKycFlow() {
  const apiService = new KycApiService({
    baseURL: 'https://api.acfmart.vn',
    authHeaders: {
      'Authorization': `Bearer ${authToken}`
    }
  });

  const handleEkycComplete = async (result: VnptEkycResult) => {
    // Submit to backend
    const response = await apiService.submitKyc(result);
    console.log('KYC submitted:', response);
  };

  return (
    <VnptEkycComponent
      onEkycComplete={handleEkycComplete}
      config={{
        LANGUAGE: 'vi',
        TYPE_DOCUMENT: 99,
        CHECK_LIVENESS_CARD: true,
        CHECK_LIVENESS_FACE: true
      }}
    />
  );
}
```

## Configuration

### VNPT eKYC SDK Configuration

All configuration options from the VNPT SDK guide are supported:

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `BACKEND_URL` | string | `https://api.idg.vnpt.vn` | VNPT API endpoint |
| `TOKEN_KEY` | string | **Required** | Your VNPT token key |
| `TOKEN_ID` | string | **Required** | Your VNPT token ID |
| `AUTHORIZION` | string | Optional | Authorization token (if not using reCAPTCHA) |
| `PARRENT_ID` | string | `ekyc_sdk_intergrated` | DOM element ID to mount SDK |
| `FLOW_TYPE` | `'DOCUMENT' \| 'FACE'` | `'DOCUMENT'` | Current flow type |
| `TYPE_DOCUMENT` | number | `99` | Document type (-1, 5, 6, 7, 99) |
| `CHECK_LIVENESS_CARD` | boolean | `true` | Enable card liveness check |
| `CHECK_LIVENESS_FACE` | boolean | `true` | Enable face liveness check |
| `COMPARE_FACE` | boolean | `true` | Enable face comparison |
| `LANGUAGE` | `'vi' \| 'en'` | `'vi'` | UI language |
| `USE_WEBCAM` | boolean | `true` | Use webcam for capture |
| `USE_UPLOAD` | boolean | `false` | Allow file upload |

### Document Type Codes

```typescript
enum DocumentType {
  ID_CARD = -1,        // National ID / CCCD
  PASSPORT = 5,        // Passport
  DRIVER_LICENSE = 6,  // Driver License
  MILITARY_ID = 7,     // Military ID
  SHOW_ALL = 99        // Show selection screen
}
```

## Backend Integration

### KYC Submission Endpoint

The `KycApiService` automatically maps eKYC results to your backend format:

```typescript
// POST /v1/sellers/me/kyc/submit
{
  "documents": [
    {
      "documentType": "NATIONAL_ID",
      "storageKey": "ekyc-results/1234567890/NATIONAL_ID.json",
      "checksum": "ekyc-abc123",
      "metadata": {
        "ocrData": { /* VNPT OCR result */ },
        "livenessCard": { /* Card liveness result */ },
        "livenessFace": { /* Face liveness result */ },
        "compareFace": { /* Face comparison result */ },
        "images": { /* Captured images (base64) */ },
        "ekycProvider": "vnpt",
        "ekycTimestamp": "2026-06-06T10:30:00.000Z"
      }
    }
  ]
}
```

### Required Backend Headers

```typescript
const apiService = new KycApiService({
  baseURL: 'https://api.acfmart.vn',
  authHeaders: {
    'Authorization': 'Bearer <firebase-token>',
    'x-user-id': '<firebase-uid>',
    'x-seller-id': '<seller-id>'
  }
});
```

## Component Lifecycle

### VnptEkycComponent Flow

```
1. Mount → Load SDK scripts from CDN
2. SDK Ready → Initialize FaceVNPTBrowserSDK
3. Start DOCUMENT flow → User captures ID
4. DOCUMENT complete → Store result
5. Start FACE flow → User does liveness check
6. FACE complete → Merge results
7. Call onEkycComplete callback
```

### SellerKycOnboarding Flow

```
1. INIT → Show requirements and instructions
2. User clicks "Start Verification"
3. EKYC_IN_PROGRESS → Launch VnptEkycComponent
4. eKYC complete → Auto-submit to backend
5. SUBMITTING → Show loading state
6. SUCCESS or ERROR → Show final state
```

## Styling

### Custom CSS

The components use BEM-style class names. Override with your own CSS:

```css
/* Onboarding container */
.seller-kyc-onboarding {
  max-width: 800px;
  margin: 0 auto;
  padding: 2rem;
}

/* eKYC container */
.vnpt-ekyc-container {
  border: 1px solid #e0e0e0;
  border-radius: 8px;
  padding: 1rem;
  margin: 1rem 0;
}

/* Loading state */
.vnpt-ekyc-loading {
  text-align: center;
  padding: 2rem;
}

/* Error state */
.vnpt-ekyc-error {
  background: #fff3f3;
  border: 1px solid #ff4444;
  border-radius: 8px;
  padding: 2rem;
  text-align: center;
}
```

### SDK UI Customization

Pass style objects in config:

```typescript
const config = {
  LIST_CHOOSE_STYLE: {
    background: '#fff',
    text_color: 'black',
    item_active_color: '#18D696',
    start_button_background: '#18D696'
  },
  CAPTURE_IMAGE_STYLE: {
    capture_btn_background: '#18D696',
    capture_btn_color: '#111127'
  }
};
```

## Error Handling

### Common Errors

```typescript
try {
  await apiService.submitKyc(result);
} catch (error) {
  // Network error
  if (error.message.includes('fetch')) {
    showNetworkError();
  }
  
  // Backend validation error
  if (error.message.includes('KYC submission failed')) {
    showValidationError(error);
  }
  
  // Authentication error
  if (error.message.includes('401')) {
    redirectToLogin();
  }
}
```

### SDK Errors

The component handles SDK loading errors automatically:

```tsx
<VnptEkycComponent
  onEkycComplete={handleComplete}
  onError={(error) => {
    console.error('SDK Error:', error);
    // Show retry button
  }}
/>
```

## Security Considerations

### Token Management

- **Never** expose `TOKEN_KEY`, `TOKEN_ID`, or `AUTHORIZION` in client-side code
- Use environment variables or server-side proxy for sensitive config
- Firebase auth tokens should be refreshed regularly

### Data Privacy

- OCR results contain PII - handle securely
- Images are base64-encoded - consider size limits
- Comply with Vietnam data protection regulations

### CORS Configuration

Ensure your backend allows requests from your frontend domain:

```typescript
// Backend: apps/api/src/main.ts
app.enableCors({
  origin: process.env.FRONTEND_ORIGINS?.split(',') || [],
  credentials: true
});
```

## Testing

### Development Mode

```bash
# Start API server
npm run api:start:dev

# Start frontend (your app)
cd apps/web
npm run dev
```

### Mock eKYC Results

For testing without real VNPT calls:

```typescript
const mockResult: VnptEkycResult = {
  type_document: -1,
  ocr_data: {
    id_number: '012345678901',
    full_name: 'NGUYEN VAN A',
    date_of_birth: '01/01/1990',
    gender: 'Nam',
    nationality: 'Việt Nam'
  },
  liveness_card: { score: 0.95, result: true },
  liveness_face: { score: 0.98, result: true },
  compare_face: { score: 0.92, result: true }
};

handleEkycComplete(mockResult);
```

## Troubleshooting

### SDK Not Loading

**Problem**: SDK scripts fail to load from CDN

**Solution**:
1. Check network connectivity
2. Verify CDN URLs are accessible
3. Check browser console for CORS errors
4. Ensure `index.html` has required `<script>` tags

### eKYC Flow Not Starting

**Problem**: Component mounts but flow doesn't start

**Solution**:
1. Verify `TOKEN_KEY` and `TOKEN_ID` are valid
2. Check `PARRENT_ID` matches a DOM element
3. Ensure `FaceVNPTBrowserSDK.init()` completes
4. Check browser console for initialization errors

### Backend Submission Fails

**Problem**: `submitKyc()` returns 400 or 500 error

**Solution**:
1. Verify auth headers are correct
2. Check backend logs for validation errors
3. Ensure seller is registered before KYC submission
4. Validate document format matches backend expectations

## API Reference

### VnptEkycComponent Props

```typescript
interface VnptEkycComponentProps {
  onEkycComplete: (result: VnptEkycResult) => void;
  onError?: (error: Error) => void;
  config?: Partial<VnptEkycConfig>;
  containerId?: string;
  className?: string;
  disabled?: boolean;
  loading?: boolean;
}
```

### KycApiService Methods

```typescript
class KycApiService {
  submitKyc(result: VnptEkycResult, options?: { metadata?: Record }): Promise<any>;
  getKycStatus(): Promise<any>;
  createVnptSession(): Promise<any>;
}
```

### SellerKycOnboarding Props

```typescript
interface SellerKycOnboardingProps {
  apiBaseURL: string;
  authToken: string;
  vnptConfig?: Partial<VnptEkycConfig>;
  onSuccess?: (kycResult: any) => void;
  onError?: (error: Error) => void;
}
```

## Example: Next.js Integration

### pages/seller/kyc.tsx

```tsx
import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { SellerKycOnboarding } from '@ivs/frontend-components';

export default function SellerKycPage() {
  const { user, getToken } = useAuth();
  const [token, setToken] = useState<string>('');

  useEffect(() => {
    getToken().then(setToken);
  }, [getToken]);

  if (!user) {
    return <div>Please login first</div>;
  }

  return (
    <div className="container">
      <SellerKycOnboarding
        apiBaseURL={process.env.NEXT_PUBLIC_API_URL || 'https://api.acfmart.vn'}
        authToken={token}
        vnptConfig={{
          LANGUAGE: 'vi',
          TYPE_DOCUMENT: 99
        }}
        onSuccess={() => {
          // Redirect to seller dashboard
          window.location.href = '/seller/dashboard';
        }}
        onError={(error) => {
          console.error('KYC Error:', error);
        }}
      />
    </div>
  );
}
```

## Migration from Mock eKYC

If you're currently using the mock eKYC provider:

1. **No backend changes required** - The `/v1/sellers/me/kyc/submit` endpoint accepts both mock and VNPT data
2. **Update metadata** - VNPT results include `ekycProvider: 'vnpt'` in metadata
3. **Enable VNPT provider** - Set `VNPT_EKYC_ENABLED=true` in backend env vars
4. **Test with smoke endpoint** - Use `/v1/internal/vnpt/ocr-id-front/smoke` to verify VNPT integration

## Support

For issues or questions:
- Check VNPT eKYC documentation: https://ekyc.vnpt.vn/vi
- Review backend logs: Cloud Run → `ivs-trust-platform-api`
- Contact VNPT support for SDK-related issues
- Open GitHub issue for component bugs
