import { API_URL } from '../config';
import { isNativeCapacitorApp } from './capacitorDetect';

export interface ClientErrorPayload {
  message: string;
  stack?: string;
  componentStack?: string;
  source?: string;
  url?: string;
  platform: 'android-apk' | 'web';
  appVersion: string;
}

const recentFingerprints = new Map<string, number>();
const DEDUPE_MS = 30_000;
let telemetryInstalled = false;

function sanitizeText(raw: string, maxLen = 1500): string {
  const cleaned = String(raw || '')
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/[?&](token|code|key)=[^&\s]+/gi, '$1=[REDACTED]');
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen) : cleaned;
}

export function reportClientError(
  error: unknown,
  context: { componentStack?: string; source?: string } = {}
): void {
  if (typeof window === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  const message =
    error instanceof Error
      ? error.message || error.name
      : typeof error === 'string'
      ? error
      : 'Unknown client error';
  const fingerprint = `${context.source || 'runtime'}:${message.slice(0, 140)}`;
  const now = Date.now();
  const prev = recentFingerprints.get(fingerprint);
  if (prev && now - prev < DEDUPE_MS) return;
  recentFingerprints.set(fingerprint, now);

  const payload: ClientErrorPayload = {
    message: sanitizeText(message, 400),
    stack: error instanceof Error && error.stack ? sanitizeText(error.stack, 1800) : undefined,
    componentStack: context.componentStack ? sanitizeText(context.componentStack, 1200) : undefined,
    source: sanitizeText(context.source || 'window', 80),
    url: sanitizeText(window.location?.pathname || '/', 200),
    platform: isNativeCapacitorApp() ? 'android-apk' : 'web',
    appVersion: '1.0.0',
  };

  try {
    void fetch(`${API_URL}/api/telemetry/client-error`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Telemetry must never break UI
  }
}

export function installClientTelemetry(): void {
  if (typeof window === 'undefined' || telemetryInstalled) return;
  telemetryInstalled = true;

  window.addEventListener('error', (event) => {
    reportClientError(event.error || event.message, { source: 'window.onerror' });
  });

  window.addEventListener('unhandledrejection', (event) => {
    reportClientError(event.reason, { source: 'unhandledrejection' });
  });
}
