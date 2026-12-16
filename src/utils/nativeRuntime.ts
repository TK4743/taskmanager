import { App as CapacitorApp } from '@capacitor/app';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { DEFAULT_PRODUCTION_NODES } from './apiLoadBalancer';
import { isNativeCapacitorApp } from './capacitorDetect';

export { isNativeCapacitorApp };

let bridgeInstalled = false;

export function getPublicWebOrigin(): string {
  if (typeof window === 'undefined' || isNativeCapacitorApp()) {
    return DEFAULT_PRODUCTION_NODES[0];
  }
  return window.location.origin;
}

function sanitizeDownloadFileName(rawName: string): string {
  const trimmed = String(rawName || 'IT-Vault-Download').trim() || 'IT-Vault-Download';
  return trimmed.replace(/[<>:"/\\|?*\x00-\x1F]/g, '_');
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      if (commaIdx === -1) {
        reject(new Error('Failed to encode downloaded blob as base64'));
        return;
      }
      resolve(result.slice(commaIdx + 1));
    };
    reader.onerror = () => reject(reader.error || new Error('FileReader error'));
    reader.readAsDataURL(blob);
  });
}

export async function saveOrShareBlobNative(blob: Blob, rawFileName: string): Promise<void> {
  const safeName = sanitizeDownloadFileName(rawFileName);
  const targetPath = `downloads/${Date.now()}-${safeName}`;
  const base64Data = await blobToBase64(blob);

  try {
    const written = await Filesystem.writeFile({
      path: targetPath,
      data: base64Data,
      directory: Directory.Cache,
      recursive: true,
    });

    await Share.share({
      title: safeName,
      files: [written.uri],
      dialogTitle: `Save or share ${safeName}`,
    });
  } catch (err) {
    // Share sheet cancellation throws "Share canceled" on Android — don't mistake user cancel for denied storage
    const msg = err instanceof Error ? err.message : String(err || '');
    const isUserCancel = /cancel/i.test(msg);
    if (!isUserCancel && isNativeCapacitorApp()) {
      openNativePermissionFallbackModal({
        requiredPermission: 'storage',
        reason: `Could not export or save "${safeName}" on this device. Please allow Storage & Media permissions or open App Settings.`,
      });
    }
    throw err;
  }
}

function installNativeBlobDownloadBridge(): void {
  const pendingBlobs = new Map<string, Blob>();
  const origCreateObjectURL = URL.createObjectURL.bind(URL);
  const origRevokeObjectURL = URL.revokeObjectURL.bind(URL);
  const origAnchorClick = HTMLAnchorElement.prototype.click;

  URL.createObjectURL = ((obj: Blob | MediaSource) => {
    const objectUrl = origCreateObjectURL(obj);
    if (obj instanceof Blob) {
      pendingBlobs.set(objectUrl, obj);
    }
    return objectUrl;
  }) as typeof URL.createObjectURL;

  URL.revokeObjectURL = ((objectUrl: string) => {
    origRevokeObjectURL(objectUrl);
    if (pendingBlobs.has(objectUrl)) {
      window.setTimeout(() => {
        pendingBlobs.delete(objectUrl);
      }, 15_000);
    }
  }) as typeof URL.revokeObjectURL;

  HTMLAnchorElement.prototype.click = function nativeDownloadInterceptClick(this: HTMLAnchorElement) {
    const href = this.getAttribute('href') || this.href || '';
    const isBlobHref = href.startsWith('blob:');
    const isDownloadDataUri = this.hasAttribute('download') && href.startsWith('data:');

    if (!isNativeCapacitorApp() || (!isBlobHref && !isDownloadDataUri)) {
      return origAnchorClick.call(this);
    }

    const fileName = this.getAttribute('download') || 'IT-Vault-Download';
    const cachedBlob = isBlobHref ? pendingBlobs.get(href) : undefined;

    void (async () => {
      try {
        const blob = cachedBlob || (await fetch(href).then((r) => r.blob()));
        await saveOrShareBlobNative(blob, fileName);
      } catch (err) {
        console.warn('[NativeDownload] Falling back to anchor click:', err);
        origAnchorClick.call(this);
      }
    })();
  };
}

export type NativePermissionKey = 'storage' | 'notifications' | 'camera' | 'clipboard' | 'all';

export interface NativePermissionsStatus {
  storage: boolean;
  notifications: boolean;
  camera: boolean;
  clipboard: boolean;
  allRequiredGranted: boolean;
  storagePermanentlyDenied?: boolean;
  notificationsPermanentlyDenied?: boolean;
  cameraPermanentlyDenied?: boolean;
}

export interface NativePermissionFallbackOptions {
  reason?: string;
  requiredPermission?: NativePermissionKey;
  onContinueAnyway?: () => void;
}

interface NativeChromeBridge {
  setChromeColor?: (hex: string, darkMode: boolean) => void;
  copyText?: (text: string) => boolean;
  getPermissionsStatusJson?: () => string;
  requestAllRequiredPermissions?: () => void;
  requestSinglePermission?: (key: string) => void;
  openAppSettings?: () => void;
  showLocalNotification?: (title: string, body: string) => boolean;
}

function getNativeBridge(): NativeChromeBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { ITVaultNativeChrome?: NativeChromeBridge }).ITVaultNativeChrome;
}

export function getNativePermissionsStatus(): NativePermissionsStatus {
  const fallback: NativePermissionsStatus = {
    storage: false,
    notifications: false,
    camera: false,
    clipboard: true,
    allRequiredGranted: false,
    storagePermanentlyDenied: false,
    notificationsPermanentlyDenied: false,
    cameraPermanentlyDenied: false,
  };
  try {
    const raw = getNativeBridge()?.getPermissionsStatusJson?.();
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return {
      storage: Boolean(parsed.storage),
      notifications: Boolean(parsed.notifications),
      camera: Boolean(parsed.camera),
      clipboard: parsed.clipboard !== false,
      allRequiredGranted: Boolean(parsed.storage && parsed.notifications),
      storagePermanentlyDenied: Boolean(parsed.storagePermanentlyDenied),
      notificationsPermanentlyDenied: Boolean(parsed.notificationsPermanentlyDenied),
      cameraPermanentlyDenied: Boolean(parsed.cameraPermanentlyDenied),
    };
  } catch {
    return fallback;
  }
}

export function openNativePermissionFallbackModal(options: NativePermissionFallbackOptions = {}): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<NativePermissionFallbackOptions>('itvault-open-permissions-modal', {
      detail: options,
    })
  );
}

export function requestNativeRequiredPermissions(permissionKey: NativePermissionKey = 'all'): void {
  try {
    const bridge = getNativeBridge();
    if (permissionKey !== 'all' && typeof bridge?.requestSinglePermission === 'function') {
      bridge.requestSinglePermission(permissionKey);
      return;
    }
    bridge?.requestAllRequiredPermissions?.();
  } catch {}
}

export function openNativeAppSettings(): void {
  try {
    getNativeBridge()?.openAppSettings?.();
  } catch {}
}

export function showNativeLocalNotification(
  title: string,
  body: string,
  triggerFallbackOnDenied = false
): boolean {
  try {
    const shown = Boolean(getNativeBridge()?.showLocalNotification?.(title, body));
    if (!shown && triggerFallbackOnDenied && isNativeCapacitorApp()) {
      openNativePermissionFallbackModal({
        requiredPermission: 'notifications',
        reason: 'Notifications permission is disabled or blocked. Allow Notifications or enable it in App Settings to receive device alerts.',
      });
    }
    return shown;
  } catch {
    return false;
  }
}

function installNativeFileInputFallbackBridge(): void {
  if (typeof document === 'undefined') return;
  const bypassedInputs = new WeakSet<HTMLInputElement>();

  document.addEventListener(
    'click',
    (event) => {
      const target = event.target;
      if (!(target instanceof HTMLInputElement) || target.type !== 'file') return;

      if (bypassedInputs.has(target)) {
        bypassedInputs.delete(target);
        return;
      }

      const status = getNativePermissionsStatus();
      if (status.storage) return;

      event.preventDefault();
      event.stopPropagation();

      openNativePermissionFallbackModal({
        requiredPermission: 'storage',
        reason: status.storagePermanentlyDenied
          ? 'Storage & Media access was previously blocked on this phone. Open App Settings to allow Photos & files, or continue with Android system picker.'
          : 'Storage & Media permission was declined earlier. Allow access now so you can upload proof screenshots, PDFs, or attachments cleanly.',
        onContinueAnyway: () => {
          bypassedInputs.add(target);
          target.click();
        },
      });
    },
    true
  );
}

export async function syncNativeStatusBar(explicitDark?: boolean): Promise<void> {
  if (!isNativeCapacitorApp()) return;
  try {
    const isDark =
      typeof explicitDark === 'boolean'
        ? explicitDark
        : document.documentElement.classList.contains('dark');
    const bgHex = isDark ? '#09090B' : '#FFFFFF';
    getNativeBridge()?.setChromeColor?.(bgHex, isDark);
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
    await StatusBar.setBackgroundColor({ color: bgHex });
  } catch {
    // Ignore status bar plugin errors on unsupported devices
  }
}

function installThemeStatusBarObserver(): void {
  void syncNativeStatusBar();
  const observer = new MutationObserver(() => {
    void syncNativeStatusBar();
  });
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  });
}

function installNativeBackButtonHandler(): void {
  void CapacitorApp.addListener('backButton', ({ canGoBack }) => {
    const openDialog = document.querySelector('[role="dialog"]');
    if (openDialog) {
      if (window.history.state?.mobileOptionsOpen) {
        window.history.back();
        return;
      }
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return;
    }

    if (canGoBack || window.history.length > 1) {
      window.history.back();
      return;
    }

    void CapacitorApp.minimizeApp();
  });
}

export function installNativeAppBridge(): void {
  if (typeof window === 'undefined' || bridgeInstalled || !isNativeCapacitorApp()) {
    return;
  }
  bridgeInstalled = true;

  document.documentElement.classList.add('cap-native-app');
  installNativeBlobDownloadBridge();
  installNativeFileInputFallbackBridge();
  installThemeStatusBarObserver();
  installNativeBackButtonHandler();
  void SplashScreen.hide().catch(() => {});
}
