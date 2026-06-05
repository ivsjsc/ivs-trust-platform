import { useCallback, useEffect, useMemo, useState } from 'react';
import { KycApiService } from './KycApiService';
import {
  getSafeKycLaunchUrl,
  getSellerFinalKycStatus,
  getLatestVnptSessionStatus,
  isTerminalKycStatus,
  type SellerKycStatus,
  type SellerKycStatusPayload,
  type StartSellerVnptKycSessionResult
} from './types';

interface SellerKycOnboardingProps {
  apiBaseURL: string;
  authToken?: string;
  authHeaders?: Record<string, string>;
  returnUrl?: string;
  pollIntervalMs?: number;
  onSessionCreated?: (session: StartSellerVnptKycSessionResult) => void;
  onSuccess?: (status: SellerKycStatusPayload) => void;
  onError?: (error: Error) => void;
}

type KycStep = 'LOADING' | 'READY' | 'REQUESTING_SESSION' | 'WAITING_PROVIDER' | 'SUCCESS' | 'ERROR';

export function SellerKycOnboarding({
  apiBaseURL,
  authToken,
  authHeaders,
  returnUrl,
  pollIntervalMs = 10000,
  onSessionCreated,
  onSuccess,
  onError
}: SellerKycOnboardingProps) {
  const [step, setStep] = useState<KycStep>('LOADING');
  const [status, setStatus] = useState<SellerKycStatusPayload | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const apiService = useMemo(
    () =>
      new KycApiService({
        baseURL: apiBaseURL,
        authHeaders: {
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
          ...authHeaders
        }
      }),
    [apiBaseURL, authHeaders, authToken]
  );

  const refreshStatus = useCallback(async () => {
    const nextStatus = await apiService.getKycStatus();
    setStatus(nextStatus);

    const finalStatus = getSellerFinalKycStatus(nextStatus);
    if (finalStatus === 'APPROVED') {
      setStep('SUCCESS');
      onSuccess?.(nextStatus);
      return nextStatus;
    }

    setStep(finalStatus === 'NOT_SUBMITTED' ? 'READY' : 'WAITING_PROVIDER');
    return nextStatus;
  }, [apiService, onSuccess]);

  useEffect(() => {
    let cancelled = false;

    async function loadInitialStatus() {
      try {
        const nextStatus = await apiService.getKycStatus();
        if (cancelled) {
          return;
        }

        setStatus(nextStatus);
        const finalStatus = getSellerFinalKycStatus(nextStatus);
        setStep(finalStatus === 'APPROVED' ? 'SUCCESS' : finalStatus === 'NOT_SUBMITTED' ? 'READY' : 'WAITING_PROVIDER');
      } catch (error) {
        if (cancelled) {
          return;
        }
        handleError(error);
      }
    }

    void loadInitialStatus();
    return () => {
      cancelled = true;
    };
  }, [apiService]);

  useEffect(() => {
    if (!status || step === 'SUCCESS' || step === 'ERROR') {
      return;
    }

    const finalStatus = getSellerFinalKycStatus(status);
    const sessionStatus = getLatestVnptSessionStatus(status);
    if (isTerminalKycStatus(finalStatus) && isTerminalKycStatus(sessionStatus)) {
      return;
    }

    const timer = window.setInterval(() => {
      void refreshStatus().catch(handleError);
    }, pollIntervalMs);

    return () => window.clearInterval(timer);
  }, [pollIntervalMs, refreshStatus, status, step]);

  const startVnptSession = useCallback(async () => {
    setStep('REQUESTING_SESSION');
    setErrorMessage(null);

    try {
      const session = await apiService.createVnptSession({
        returnUrl: returnUrl ?? getDefaultReturnUrl()
      });
      onSessionCreated?.(session);

      const launchUrl = getSafeKycLaunchUrl(session);
      if (launchUrl) {
        window.location.assign(launchUrl);
        return;
      }

      await refreshStatus();
    } catch (error) {
      handleError(error);
    }
  }, [apiService, onSessionCreated, refreshStatus, returnUrl]);

  function handleError(error: unknown) {
    const safeMessage = error instanceof Error ? error.message : 'KYC request failed';
    setErrorMessage(safeMessage);
    setStep('ERROR');
    onError?.(error instanceof Error ? error : new Error(safeMessage));
  }

  const finalStatus = getSellerFinalKycStatus(status);
  const sessionStatus = getLatestVnptSessionStatus(status);

  return (
    <div className="seller-kyc-onboarding">
      <div className="kyc-panel">
        <div className="kyc-header">
          <p className="kyc-eyebrow">VNPT eKYC</p>
          <h1>Seller identity verification</h1>
          <p>
            This flow uses IVS Trust Platform server-side VNPT orchestration. The browser does not store or submit raw
            OCR payloads, identity numbers, provider tokens, or captured images.
          </p>
        </div>

        <div className="kyc-status-grid">
          <StatusTile label="Seller KYC" value={finalStatus} />
          <StatusTile label="Latest VNPT session" value={sessionStatus} />
        </div>

        {step === 'LOADING' && <p className="kyc-muted">Loading KYC status...</p>}
        {step === 'REQUESTING_SESSION' && <p className="kyc-muted">Creating a VNPT eKYC session...</p>}
        {step === 'WAITING_PROVIDER' && (
          <p className="kyc-muted">KYC is in progress. This page will refresh the status automatically.</p>
        )}
        {step === 'SUCCESS' && <p className="kyc-success">KYC has been approved.</p>}
        {step === 'ERROR' && <p className="kyc-error">{errorMessage}</p>}

        <div className="kyc-actions">
          <button type="button" className="kyc-primary-button" onClick={startVnptSession} disabled={step === 'REQUESTING_SESSION'}>
            {step === 'REQUESTING_SESSION' ? 'Creating session...' : 'Start VNPT eKYC'}
          </button>
          <button type="button" className="kyc-secondary-button" onClick={() => void refreshStatus().catch(handleError)}>
            Refresh status
          </button>
        </div>
      </div>
    </div>
  );
}

function StatusTile({ label, value }: { label: string; value: SellerKycStatus }) {
  return (
    <div className="kyc-status-tile">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function getDefaultReturnUrl(): string | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }

  return window.location.href;
}

export default SellerKycOnboarding;
