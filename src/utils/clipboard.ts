/**
 * Safe cross-platform clipboard copy prioritizing Android ClipboardManager in Capacitor APK,
 * followed by Web Clipboard API and execCommand fallback.
 */
export async function copyToClipboardSafe(text: string): Promise<boolean> {
  if (!text) return false;

  try {
    const nativeBridge = (window as unknown as {
      ITVaultNativeChrome?: { copyText?: (val: string) => boolean };
    }).ITVaultNativeChrome;
    if (nativeBridge && typeof nativeBridge.copyText === 'function') {
      if (nativeBridge.copyText(text)) {
        return true;
      }
    }
  } catch {
    // Fall through to browser clipboard APIs
  }

  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy textarea fallback below
  }

  try {
    if (typeof document === 'undefined') return false;
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const copied = document.execCommand('copy');
    document.body.removeChild(textarea);
    if (!copied) {
      notifyClipboardBlockedIfNative();
    }
    return copied;
  } catch {
    notifyClipboardBlockedIfNative();
    return false;
  }
}

function notifyClipboardBlockedIfNative(): void {
  if (typeof window === 'undefined') return;
  const hasNativeBridge = Boolean(
    (window as unknown as { ITVaultNativeChrome?: unknown }).ITVaultNativeChrome
  );
  if (!hasNativeBridge) return;
  window.dispatchEvent(
    new CustomEvent('itvault-open-permissions-modal', {
      detail: {
        requiredPermission: 'clipboard',
        reason:
          'Clipboard copy was blocked by your device security settings. Open App Settings & Permissions to inspect access.',
      },
    })
  );
}
