import React, { useEffect, useState, useCallback, useRef } from 'react';
import { WifiOff, Wifi, RefreshCw } from 'lucide-react';
import { API_URL } from '../../config';

export interface NetworkStatusBannerProps {
  onReconnect?: () => void;
}

export const NetworkStatusBanner: React.FC<NetworkStatusBannerProps> = ({ onReconnect }) => {
  const [isOffline, setIsOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [showReconnected, setShowReconnected] = useState<boolean>(false);
  const [checking, setChecking] = useState<boolean>(false);
  const wasOfflineRef = useRef<boolean>(isOffline);

  const handleBackOnline = useCallback(() => {
    setIsOffline(false);
    if (wasOfflineRef.current) {
      wasOfflineRef.current = false;
      setShowReconnected(true);
      onReconnect?.();
      window.setTimeout(() => setShowReconnected(false), 3000);
    }
  }, [onReconnect]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const onOffline = () => {
      wasOfflineRef.current = true;
      setShowReconnected(false);
      setIsOffline(true);
    };

    const onOnline = () => {
      handleBackOnline();
    };

    const onNetworkSignal = (ev: Event) => {
      const detail = (ev as CustomEvent<{ online?: boolean }>).detail;
      if (detail?.online === false) onOffline();
      else if (detail?.online === true) onOnline();
    };

    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    window.addEventListener('itvault-network-state', onNetworkSignal);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('itvault-network-state', onNetworkSignal);
    };
  }, [handleBackOnline]);

  const handleRetryCheck = async () => {
    setChecking(true);
    try {
      const controller = new AbortController();
      const t = window.setTimeout(() => controller.abort(), 4500);
      const res = await fetch(`${API_URL}/health`, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });
      window.clearTimeout(t);
      if (res.ok || navigator.onLine) {
        handleBackOnline();
      }
    } catch {
      if (typeof navigator !== 'undefined' && navigator.onLine) {
        // Device interface returned; only health endpoint timed out
        setIsOffline(true);
      }
    } finally {
      setChecking(false);
    }
  };

  if (!isOffline && !showReconnected) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`w-full px-3 sm:px-5 py-2 text-xs font-bold flex items-center justify-between gap-2 shrink-0 border-b transition-colors z-40 ${
        isOffline
          ? 'bg-rose-600 text-white border-rose-700'
          : 'bg-emerald-600 text-white border-emerald-700'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {isOffline ? <WifiOff size={14} className="shrink-0" /> : <Wifi size={14} className="shrink-0" />}
        <span className="truncate">
          {isOffline
            ? 'No internet connection — Viewing cached workspace until signal returns.'
            : 'Back online — Connection restored & syncing workspace.'}
        </span>
      </div>

      {isOffline && (
        <button
          type="button"
          onClick={handleRetryCheck}
          disabled={checking}
          className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-extrabold flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw size={12} className={checking ? 'animate-spin' : ''} />
          {checking ? 'Checking...' : 'Retry'}
        </button>
      )}
    </div>
  );
};

export default NetworkStatusBanner;
