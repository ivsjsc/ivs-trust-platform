import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  VnptEkycConfig,
  VnptEkycResult,
  VnptEkycComponentProps,
  DocumentType,
  VnptEkycSDK
} from './types';

declare global {
  interface Window {
    FaceVNPTBrowserSDK?: {
      init: () => Promise<void>;
    };
    ekycsdk?: VnptEkycSDK;
  }
}

// Default SDK Configuration
const DEFAULT_CONFIG: Partial<VnptEkycConfig> = {
  BACKEND_URL: 'https://api.idg.vnpt.vn',
  ENABLE_GGCAPCHAR: true,
  FLOW_TYPE: 'DOCUMENT',
  SHOW_RESULT: true,
  SHOW_HELP: true,
  SHOW_TRADEMARK: false,
  CHECK_LIVENESS_CARD: true,
  CHECK_LIVENESS_FACE: true,
  CHECK_MASKED_FACE: true,
  COMPARE_FACE: true,
  LANGUAGE: 'vi',
  LIST_ITEM: [-1, 5, 6, 7],
  TYPE_DOCUMENT: DocumentType.SHOW_ALL,
  USE_WEBCAM: true,
  USE_UPLOAD: false,
  ADVANCE_LIVENESS_FACE: true
};

// CDN URLs for SDK dependencies
const CDN_URLS = {
  lottie: 'https://cdnjs.cloudflare.com/ajax/libs/bodymovin/5.7.4/lottie.min.js',
  vnptBrowserSDK: 'https://ekyc-web.icenter.ai/lib/VNPTBrowserSDKApp.js',
  jsQR: 'https://ekyc-web.icenter.ai/lib/jsQR.js',
  sdkScript: './ekyc-web-sdk-2.1.0.js',
  sdkStyles: './ekyc-web-sdk-2.1.0.css'
};

/**
 * VNPT eKYC SDK React Component Wrapper
 * 
 * This component handles:
 * - Loading VNPT eKYC SDK scripts from CDN
 * - Initializing the SDK with configuration
 * - Running document verification flow
 * - Running face liveness check flow
 * - Returning complete eKYC results to parent component
 */
export const VnptEkycComponent: React.FC<VnptEkycComponentProps> = ({
  onEkycComplete,
  onError,
  config = {},
  containerId = 'ekyc_sdk_intergrated',
  className = '',
  disabled = false,
  loading = false
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isSDKLoading, setIsSDKLoading] = useState(true);
  const [isSDKReady, setIsSDKReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentFlow, setCurrentFlow] = useState<'DOCUMENT' | 'FACE'>('DOCUMENT');
  const [documentResult, setDocumentResult] = useState<VnptEkycResult | null>(null);

  // Load external script helper
  const loadScript = useCallback((src: string, id: string): Promise<void> => {
    return new Promise((resolve, reject) => {
      if (document.getElementById(id)) {
        resolve();
        return;
      }

      const script = document.createElement('script');
      script.id = id;
      script.src = src;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error(`Failed to load script: ${src}`));
      document.head.appendChild(script);
    });
  }, []);

  // Load external stylesheet helper
  const loadStylesheet = useCallback((href: string, id: string): Promise<void> => {
    return new Promise((resolve, reject) => {
      if (document.getElementById(id)) {
        resolve();
        return;
      }

      const link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      link.href = href;
      link.onload = () => resolve();
      link.onerror = () => reject(new Error(`Failed to load stylesheet: ${href}`));
      document.head.appendChild(link);
    });
  }, []);

  // Initialize SDK
  const initializeSDK = useCallback(async () => {
    try {
      setIsSDKLoading(true);
      setError(null);

      // Load CDN dependencies
      await Promise.all([
        loadScript(CDN_URLS.lottie, 'lottie-sdk'),
        loadScript(CDN_URLS.vnptBrowserSDK, 'oval_custom'),
        loadScript(CDN_URLS.jsQR, 'jsqr-sdk')
      ]);

      // Load SDK script and styles
      await Promise.all([
        loadScript(CDN_URLS.sdkScript, 'vnpt_ekyc_sdk'),
        loadStylesheet(CDN_URLS.sdkStyles, 'vnpt_ekyc_styles')
      ]);

      // Wait for SDK script to load
      await new Promise<void>((resolve, reject) => {
        let checks = 0;
        const checkSDK = setInterval(() => {
          if (window.FaceVNPTBrowserSDK && window.ekycsdk) {
            clearInterval(checkSDK);
            resolve();
          }
          checks += 1;
          if (checks > 100) {
            clearInterval(checkSDK);
            reject(new Error('VNPT eKYC SDK did not become ready'));
          }
        }, 100);
      });

      // Initialize FaceVNPTBrowserSDK
      await window.FaceVNPTBrowserSDK!.init();

      setIsSDKReady(true);
      setIsSDKLoading(false);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to initialize VNPT eKYC SDK';
      setError(errorMessage);
      setIsSDKLoading(false);
      onError?.(err instanceof Error ? err : new Error(errorMessage));
    }
  }, [loadScript, loadStylesheet, onError]);

  // Start eKYC Flow
  const startEkycFlow = useCallback(
    (flowType: 'DOCUMENT' | 'FACE', documentType?: number) => {
      if (!window.ekycsdk || !isSDKReady) {
        setError('SDK is not ready');
        return;
      }

      const mergedConfig: VnptEkycConfig = {
        ...DEFAULT_CONFIG,
        ...config,
        PARRENT_ID: containerId,
        FLOW_TYPE: flowType,
        TYPE_DOCUMENT: flowType === 'FACE' ? (documentType ?? DocumentType.ID_CARD) : config.TYPE_DOCUMENT ?? DocumentType.SHOW_ALL
      } as VnptEkycConfig;

      window.ekycsdk.init(mergedConfig, async (result: VnptEkycResult) => {
        if (flowType === 'DOCUMENT') {
          // Store document result and start face flow
          setDocumentResult(result);
          setCurrentFlow('FACE');

          // Small delay before starting face flow
          setTimeout(() => {
            startEkycFlow('FACE', result.type_document);
          }, 500);
        } else {
          // Face flow complete - merge results
          const completeResult = {
            ...documentResult,
            ...result,
            type_document: documentResult?.type_document ?? result.type_document
          };

          setDocumentResult(null);
          setCurrentFlow('DOCUMENT');
          onEkycComplete(completeResult);
        }
      });
    },
    [config, containerId, isSDKReady, documentResult, onEkycComplete]
  );

  // Load SDK on mount
  useEffect(() => {
    if (!disabled) {
      initializeSDK();
    }

    // Cleanup on unmount
    return () => {
      // Remove SDK elements if needed
      const sdkElement = document.getElementById('vnpt_ekyc');
      if (sdkElement) {
        sdkElement.remove();
      }
    };
  }, [disabled, initializeSDK]);

  // Auto-start document flow when SDK is ready
  useEffect(() => {
    if (isSDKReady && !disabled && currentFlow === 'DOCUMENT' && !documentResult) {
      startEkycFlow('DOCUMENT');
    }
  }, [isSDKReady, disabled, currentFlow, documentResult, startEkycFlow]);

  // Show result view
  const showResult = useCallback(
    (result: VnptEkycResult) => {
      if (window.ekycsdk) {
        window.ekycsdk.viewResult(result.type_document, result);
      }
    },
    []
  );

  // Restart eKYC flow
  const restart = useCallback(() => {
    setDocumentResult(null);
    setCurrentFlow('DOCUMENT');
    setError(null);
    startEkycFlow('DOCUMENT');
  }, [startEkycFlow]);

  if (disabled) {
    return null;
  }

  if (isSDKLoading || loading) {
    return (
      <div className={`vnpt-ekyc-loading ${className}`}>
        <div className="loading-spinner"></div>
        <p>Initializing VNPT eKYC SDK...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`vnpt-ekyc-error ${className}`}>
        <div className="error-icon">⚠️</div>
        <h3>eKYC SDK Error</h3>
        <p>{error}</p>
        <button onClick={restart} className="retry-button">
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className={`vnpt-ekyc-container ${className}`}>
      <div id={containerId} ref={containerRef} />
      
      {/* Status indicator */}
      <div className="ekyc-status">
        {currentFlow === 'DOCUMENT' && <p>📄 Document Verification in Progress...</p>}
        {currentFlow === 'FACE' && <p>👤 Face Liveness Check in Progress...</p>}
      </div>

      {/* Action buttons */}
      <div className="ekyc-actions">
        <button onClick={restart} className="restart-button">
          🔄 Restart eKYC
        </button>
      </div>
    </div>
  );
};

export default VnptEkycComponent;
