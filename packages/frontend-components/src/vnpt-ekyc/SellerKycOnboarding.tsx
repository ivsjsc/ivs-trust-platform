import React, { useState, useCallback } from 'react';
import {
  VnptEkycComponent,
  VnptEkycResult,
  KycApiService,
  VnptEkycConfig
} from '../vnpt-ekyc';

interface SellerKycOnboardingProps {
  apiBaseURL: string;
  authToken: string;
  vnptConfig?: Partial<VnptEkycConfig>;
  onSuccess?: (kycResult: any) => void;
  onError?: (error: Error) => void;
}

type KycStep = 'INIT' | 'EKYC_IN_PROGRESS' | 'SUBMITTING' | 'SUCCESS' | 'ERROR';

/**
 * Seller KYC Onboarding Page Component
 * 
 * Complete onboarding flow that:
 * 1. Shows introduction and requirements
 * 2. Launches VNPT eKYC SDK for document verification + face liveness
 * 3. Submits results to backend KYC endpoint
 * 4. Shows success/error states
 */
export const SellerKycOnboarding: React.FC<SellerKycOnboardingProps> = ({
  apiBaseURL,
  authToken,
  vnptConfig = {},
  onSuccess,
  onError
}) => {
  const [step, setStep] = useState<KycStep>('INIT');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [ekycResult, setEkycResult] = useState<VnptEkycResult | null>(null);

  // Initialize API service
  const apiService = new KycApiService({
    baseURL: apiBaseURL,
    authHeaders: {
      'Authorization': `Bearer ${authToken}`
    }
  });

  // Handle eKYC completion
  const handleEkycComplete = useCallback(
    async (result: VnptEkycResult) => {
      setEkycResult(result);
      setStep('SUBMITTING');

      try {
        // Submit KYC to backend
        const kycResponse = await apiService.submitKyc(result, {
          metadata: {
            flowType: 'vnpt-sdk-web',
            completedAt: new Date().toISOString()
          }
        });

        setStep('SUCCESS');
        onSuccess?.(kycResponse);
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'KYC submission failed';
        setErrorMessage(errorMessage);
        setStep('ERROR');
        onError?.(error instanceof Error ? error : new Error(errorMessage));
      }
    },
    [apiService, onSuccess, onError]
  );

  // Handle eKYC error
  const handleEkycError = useCallback(
    (error: Error) => {
      setErrorMessage(error.message);
      setStep('ERROR');
      onError?.(error);
    },
    [onError]
  );

  // Restart the flow
  const handleRestart = useCallback(() => {
    setStep('INIT');
    setErrorMessage('');
    setEkycResult(null);
  }, []);

  // Start eKYC process
  const handleStartEkyc = useCallback(() => {
    setStep('EKYC_IN_PROGRESS');
  }, []);

  // Render step: Initial
  const renderInitStep = () => (
    <div className="kyc-onboarding-init">
      <div className="kyc-header">
        <h1>📋 Seller Identity Verification</h1>
        <p>Complete KYC verification to start selling on ACFMart</p>
      </div>

      <div className="kyc-requirements">
        <h2>Requirements</h2>
        <ul>
          <li>✅ Valid government-issued ID (National ID, Passport, Driver License, or Military ID)</li>
          <li>✅ Good lighting for clear photo capture</li>
          <li>✅ Webcam or camera access enabled</li>
          <li>✅ Stable internet connection</li>
        </ul>
      </div>

      <div className="kyc-process">
        <h2>Verification Process</h2>
        <div className="process-steps">
          <div className="step">
            <div className="step-number">1</div>
            <h3>Document Verification</h3>
            <p>Upload or capture your ID document</p>
          </div>
          <div className="step">
            <div className="step-number">2</div>
            <h3>Face Liveness Check</h3>
            <p>Verify your identity with a live selfie</p>
          </div>
          <div className="step">
            <div className="step-number">3</div>
            <h3>Submission</h3>
            <p>Results sent for review (typically 1-2 business days)</p>
          </div>
        </div>
      </div>

      <div className="kyc-privacy">
        <h2>🔒 Privacy & Security</h2>
        <p>
          Your data is encrypted and processed securely via VNPT eKYC. 
          We comply with Vietnam's data protection regulations.
        </p>
      </div>

      <button className="kyc-start-button" onClick={handleStartEkyc}>
        Start Verification
      </button>
    </div>
  );

  // Render step: eKYC in progress
  const renderEkycInProgress = () => (
    <div className="kyc-onboarding-ekyc">
      <div className="kyc-header">
        <h2>🎯 Identity Verification in Progress</h2>
        <p>Please follow the instructions on screen</p>
      </div>

      <VnptEkycComponent
        onEkycComplete={handleEkycComplete}
        onError={handleEkycError}
        config={{
          LANGUAGE: 'vi',
          TYPE_DOCUMENT: 99, // Show all document types
          CHECK_LIVENESS_CARD: true,
          CHECK_LIVENESS_FACE: true,
          COMPARE_FACE: true,
          ...vnptConfig
        }}
        containerId="seller-kyc-ekyc-container"
      />
    </div>
  );

  // Render step: Submitting
  const renderSubmitting = () => (
    <div className="kyc-onboarding-submitting">
      <div className="loading-animation">
        <div className="spinner"></div>
      </div>
      <h2>📤 Submitting Your Verification</h2>
      <p>Please wait while we securely submit your KYC data...</p>
    </div>
  );

  // Render step: Success
  const renderSuccess = () => (
    <div className="kyc-onboarding-success">
      <div className="success-icon">✅</div>
      <h2>Verification Submitted Successfully!</h2>
      
      <div className="success-details">
        <p>Your KYC documents have been submitted for review.</p>
        
        {ekycResult?.ocr_data?.full_name && (
          <div className="verified-info">
            <h3>Verified Information:</h3>
            <p><strong>Name:</strong> {ekycResult.ocr_data.full_name}</p>
            <p><strong>Document Type:</strong> {getDocumentTypeName(ekycResult.type_document)}</p>
            {ekycResult.ocr_data.id_number && (
              <p><strong>ID Number:</strong> {maskSensitive(ekycResult.ocr_data.id_number)}</p>
            )}
          </div>
        )}

        <div className="next-steps">
          <h3>Next Steps:</h3>
          <ol>
            <li>Our team will review your documents (1-2 business days)</li>
            <li>You'll receive an email notification once approved</li>
            <li>Start listing your products on ACFMart!</li>
          </ol>
        </div>
      </div>

      <button className="kyc-done-button" onClick={() => onSuccess?.({})}>
        Go to Dashboard
      </button>
    </div>
  );

  // Render step: Error
  const renderError = () => (
    <div className="kyc-onboarding-error">
      <div className="error-icon">❌</div>
      <h2>Verification Failed</h2>
      <p className="error-message">{errorMessage}</p>

      <div className="error-help">
        <h3>Common Issues:</h3>
        <ul>
          <li>Document photo is blurry or unclear</li>
          <li>Face not clearly visible during liveness check</li>
          <li>Poor lighting conditions</li>
          <li>Document expired or invalid</li>
        </ul>
      </div>

      <div className="error-actions">
        <button className="retry-button" onClick={handleRestart}>
          🔄 Try Again
        </button>
        <button className="contact-support-button">
          📞 Contact Support
        </button>
      </div>
    </div>
  );

  return (
    <div className="seller-kyc-onboarding">
      {step === 'INIT' && renderInitStep()}
      {step === 'EKYC_IN_PROGRESS' && renderEkycInProgress()}
      {step === 'SUBMITTING' && renderSubmitting()}
      {step === 'SUCCESS' && renderSuccess()}
      {step === 'ERROR' && renderError()}
    </div>
  );
};

// Helper: Get document type name
function getDocumentTypeName(type: number): string {
  switch (type) {
    case -1:
      return 'National ID';
    case 5:
      return 'Passport';
    case 6:
      return 'Driver License';
    case 7:
      return 'Military ID';
    default:
      return 'Unknown';
  }
}

// Helper: Mask sensitive data
function maskSensitive(data: string): string {
  if (data.length <= 4) return '****';
  return '*'.repeat(data.length - 4) + data.slice(-4);
}

export default SellerKycOnboarding;
