import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  FolderOpen,
  Bell,
  Camera,
  ClipboardCheck,
  CheckCircle2,
  AlertCircle,
  Settings,
} from 'lucide-react';
import { FloatingModal } from './FloatingModal';
import { Button } from '../ui/Button';
import {
  getNativePermissionsStatus,
  openNativeAppSettings,
  requestNativeRequiredPermissions,
  showNativeLocalNotification,
  type NativePermissionKey,
  type NativePermissionsStatus,
} from '../../utils/nativeRuntime';
import { copyToClipboardSafe } from '../../utils/clipboard';

export interface NativePermissionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onToast?: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
  contextReason?: string | null;
  highlightedPermission?: NativePermissionKey;
  onContinueAnyway?: (() => void) | null;
}

function useNativePermissionsController(
  active: boolean,
  onToast?: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void,
  preferredKey: NativePermissionKey = 'all'
) {
  const [status, setStatus] = useState<NativePermissionsStatus>(() => getNativePermissionsStatus());
  const [requestedOnce, setRequestedOnce] = useState(false);

  useEffect(() => {
    if (!active) return;
    setStatus(getNativePermissionsStatus());

    const handleUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<NativePermissionsStatus>).detail;
      const next = detail || getNativePermissionsStatus();
      setStatus(next);
      if (next.allRequiredGranted && next.camera) {
        onToast?.('All Android app permissions are active!', 'success');
      }
    };

    window.addEventListener('itvault-permissions-updated', handleUpdate);
    return () => window.removeEventListener('itvault-permissions-updated', handleUpdate);
  }, [active, onToast]);

  const handleGrantAll = (overrideKey?: NativePermissionKey) => {
    setRequestedOnce(true);
    requestNativeRequiredPermissions(overrideKey || preferredKey);
  };

  const handleTestNotification = () => {
    const shown = showNativeLocalNotification(
      'VSBEC IT Vault',
      'Notifications, proof uploads & clipboard access are ready.'
    );
    if (shown) {
      onToast?.('Sample Android notification sent!', 'success');
    } else if (status.notificationsPermanentlyDenied) {
      onToast?.(
        'Notifications were blocked earlier. Tap App Settings -> Notifications to enable alerts.',
        'warning'
      );
    } else {
      onToast?.('Please allow Notifications permission first.', 'warning');
      handleGrantAll('notifications');
    }
  };

  const handleVerifyClipboard = async () => {
    const ok = await copyToClipboardSafe('VSBEC IT Vault Ready');
    onToast?.(
      ok ? 'Clipboard access verified!' : 'Clipboard blocked — check App Settings.',
      ok ? 'success' : 'error'
    );
  };

  const rows = [
    {
      id: 'storage' as const,
      title: 'Storage & Media Files',
      desc: 'Required to select proof screenshots/PDFs and save exported reports.',
      granted: status.storage,
      permanentlyDenied: Boolean(status.storagePermanentlyDenied),
      icon: <FolderOpen size={18} className="text-indigo-500" />,
      requiredLabel: 'Declined · Required',
    },
    {
      id: 'notifications' as const,
      title: 'Notifications & Alerts',
      desc: 'Instant alerts for new assignments, deadlines, and verification status.',
      granted: status.notifications,
      permanentlyDenied: Boolean(status.notificationsPermanentlyDenied),
      icon: <Bell size={18} className="text-amber-500" />,
      requiredLabel: 'Declined · Required',
    },
    {
      id: 'camera' as const,
      title: 'Camera Access',
      desc: 'Optional live photo capture when submitting proof receipts.',
      granted: status.camera,
      permanentlyDenied: Boolean(status.cameraPermanentlyDenied),
      icon: <Camera size={18} className="text-emerald-500" />,
      requiredLabel: 'Recommended',
    },
    {
      id: 'clipboard' as const,
      title: 'Clipboard Access',
      desc: 'Native Android ClipboardManager for Telegram links, filenames & share URLs.',
      granted: status.clipboard,
      permanentlyDenied: false,
      icon: <ClipboardCheck size={18} className="text-sky-500" />,
      requiredLabel: 'Active',
    },
  ];

  const allGranted = status.storage && status.notifications && status.camera;
  const anyPermanentlyDenied = Boolean(
    status.storagePermanentlyDenied || status.notificationsPermanentlyDenied
  );

  return {
    status,
    rows,
    allGranted,
    anyPermanentlyDenied,
    requestedOnce,
    handleGrantAll,
    handleTestNotification,
    handleVerifyClipboard,
  };
}

interface NativePermissionsChecklistProps {
  rows: ReturnType<typeof useNativePermissionsController>['rows'];
  allGranted: boolean;
  anyPermanentlyDenied: boolean;
  requestedOnce: boolean;
  highlightedPermission?: NativePermissionKey;
  contextReason?: string | null;
  onVerifyClipboard: () => void;
  onTestNotification: () => void;
  onRequestSingle?: (key: NativePermissionKey) => void;
}

const NativePermissionsChecklist: React.FC<NativePermissionsChecklistProps> = ({
  rows,
  allGranted,
  anyPermanentlyDenied,
  requestedOnce,
  highlightedPermission = 'all',
  contextReason,
  onVerifyClipboard,
  onTestNotification,
  onRequestSingle,
}) => (
  <div className="space-y-3">
    {(contextReason || anyPermanentlyDenied) && !allGranted && (
      <div
        className={`p-3 rounded-2xl border text-xs leading-snug flex items-start gap-2.5 ${
          anyPermanentlyDenied
            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
            : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
        }`}
      >
        <AlertCircle size={17} className="shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-extrabold">
            {contextReason
              ? contextReason
              : 'Some permissions were previously denied on Android.'}
          </p>
          {anyPermanentlyDenied && (
            <p className="text-[11px] opacity-90">
              Android disabled the popup after earlier denial. Tap <strong>App Settings</strong> &rarr; <strong>Permissions</strong> to switch Photos/Files &amp; Notifications ON.
            </p>
          )}
        </div>
      </div>
    )}

    {rows.map((row) => {
      const isHighlighted = highlightedPermission === row.id && !row.granted;
      return (
        <div
          key={row.id}
          className={`p-3.5 rounded-2xl border flex items-start justify-between gap-3 transition-colors ${
            isHighlighted
              ? 'border-rose-300 dark:border-rose-700 bg-rose-50/70 dark:bg-rose-950/20'
              : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-[#181820]'
          }`}
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-700 flex items-center justify-center shrink-0 mt-0.5">
              {row.icon}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-zinc-900 dark:text-white leading-snug">
                {row.title}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                {row.desc}
              </p>
              {!row.granted && row.permanentlyDenied && (
                <button
                  type="button"
                  onClick={() => openNativeAppSettings()}
                  className="mt-1.5 text-[11px] font-extrabold text-rose-600 dark:text-rose-400 underline underline-offset-2 cursor-pointer"
                >
                  Open App Settings &rarr; Permissions
                </button>
              )}
              {!row.granted && !row.permanentlyDenied && row.id !== 'clipboard' && onRequestSingle && (
                <button
                  type="button"
                  onClick={() => onRequestSingle(row.id)}
                  className="mt-1.5 text-[11px] font-extrabold text-indigo-600 dark:text-indigo-400 underline underline-offset-2 cursor-pointer"
                >
                  Allow {row.id === 'storage' ? 'Storage' : row.id === 'notifications' ? 'Notifications' : 'Camera'}
                </button>
              )}
            </div>
          </div>

          <span
            className={`px-2 py-1 rounded-full text-[10px] font-black uppercase tracking-wide shrink-0 flex items-center gap-1 ${
              row.granted
                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                : row.permanentlyDenied
                ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
            }`}
          >
            {row.granted ? <CheckCircle2 size={11} /> : <AlertCircle size={11} />}
            {row.granted ? 'Allowed' : row.permanentlyDenied ? 'Blocked' : row.requiredLabel}
          </span>
        </div>
      );
    })}

    <div className="flex items-center gap-2 pt-1">
      <button
        type="button"
        onClick={onVerifyClipboard}
        className="flex-1 py-2 px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-[11px] font-bold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
      >
        Test Clipboard Copy
      </button>
      <button
        type="button"
        onClick={onTestNotification}
        className="flex-1 py-2 px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-[11px] font-bold text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
      >
        Test Notification
      </button>
    </div>

    {requestedOnce && !allGranted && !anyPermanentlyDenied && (
      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug">
        If Android didn&rsquo;t show a popup again (previously denied), tap <strong>App Settings</strong> to enable Storage, Camera, or Notifications manually.
      </p>
    )}
  </div>
);

export const NativePermissionsSettingsCard: React.FC<{
  onToast?: (msg: string, type?: 'success' | 'error' | 'info' | 'warning') => void;
}> = ({ onToast }) => {
  const {
    rows,
    allGranted,
    anyPermanentlyDenied,
    requestedOnce,
    handleGrantAll,
    handleTestNotification,
    handleVerifyClipboard,
  } = useNativePermissionsController(true, onToast);

  return (
    <div className="p-4 sm:p-5 rounded-2xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/40 dark:bg-indigo-950/20 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h4 className="text-sm font-black text-zinc-900 dark:text-white">
              Android App Permissions &amp; Access
            </h4>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Storage/gallery proof uploads, camera capture, native clipboard, and notification alerts.
            </p>
          </div>
        </div>
      </div>

      <NativePermissionsChecklist
        rows={rows}
        allGranted={allGranted}
        anyPermanentlyDenied={anyPermanentlyDenied}
        requestedOnce={requestedOnce}
        onVerifyClipboard={handleVerifyClipboard}
        onTestNotification={handleTestNotification}
        onRequestSingle={(key) => handleGrantAll(key)}
      />

      <div className="flex flex-wrap gap-2 pt-1">
        <Button
          type="button"
          onClick={() => (anyPermanentlyDenied ? openNativeAppSettings() : handleGrantAll('all'))}
          className="flex-1 min-w-[180px] bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold gap-1.5"
        >
          <ShieldCheck size={14} />
          {anyPermanentlyDenied
            ? 'Enable in App Settings'
            : allGranted
            ? 'Re-check Permissions'
            : 'Allow Required Permissions'}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => openNativeAppSettings()}
          className="text-xs font-bold gap-1.5"
        >
          <Settings size={14} /> Open App Settings
        </Button>
      </div>
    </div>
  );
};

export const NativePermissionsModal: React.FC<NativePermissionsModalProps> = ({
  isOpen,
  onClose,
  onToast,
  contextReason,
  highlightedPermission,
  onContinueAnyway,
}) => {
  const targetPermission: NativePermissionKey = highlightedPermission || 'all';
  const {
    status,
    rows,
    allGranted,
    anyPermanentlyDenied,
    requestedOnce,
    handleGrantAll,
    handleTestNotification,
    handleVerifyClipboard,
  } = useNativePermissionsController(isOpen, onToast, targetPermission);

  const neededPermissionSatisfied =
    targetPermission === 'storage'
      ? status.storage
      : targetPermission === 'notifications'
      ? status.notifications
      : targetPermission === 'camera'
      ? status.camera
      : allGranted;

  return (
    <FloatingModal
      isOpen={isOpen}
      onClose={onClose}
      title="App Permissions & Access"
      description={
        contextReason
          ? 'Additional device access is needed to continue cleanly.'
          : 'Grant essential device permissions so proofs, reports, notifications, and clipboard work smoothly.'
      }
      icon={<ShieldCheck size={22} className="text-indigo-600 dark:text-indigo-400" />}
      maxWidth="md"
      footer={
        <div className="flex flex-col w-full gap-2">
          <div className="flex flex-col sm:flex-row w-full gap-2">
            {onContinueAnyway && neededPermissionSatisfied ? (
              <Button
                type="button"
                onClick={() => {
                  onClose();
                  onContinueAnyway();
                }}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold gap-1.5"
              >
                <CheckCircle2 size={15} /> Permission Allowed &mdash; Continue Now
              </Button>
            ) : !allGranted ? (
              <>
                <Button
                  type="button"
                  variant={anyPermanentlyDenied ? 'primary' : 'outline'}
                  onClick={() => openNativeAppSettings()}
                  className={
                    anyPermanentlyDenied
                      ? 'w-full sm:flex-1 bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold gap-1.5'
                      : 'w-full sm:w-auto text-xs font-bold gap-1.5'
                  }
                >
                  <Settings size={14} /> Open App Settings
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={onClose}
                  className="w-full sm:w-auto text-xs font-bold"
                >
                  Later
                </Button>
                {!anyPermanentlyDenied && (
                  <Button
                    type="button"
                    onClick={() => handleGrantAll(targetPermission)}
                    className="w-full sm:flex-1 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold gap-1.5"
                  >
                    <ShieldCheck size={15} />
                    {requestedOnce
                      ? 'Retry Permission Prompt'
                      : targetPermission !== 'all'
                      ? 'Allow Needed Access'
                      : 'Allow All Required Permissions'}
                  </Button>
                )}
              </>
            ) : (
              <Button
                type="button"
                onClick={onClose}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold gap-1.5"
              >
                <CheckCircle2 size={15} /> All Set &mdash; Continue
              </Button>
            )}
          </div>

          {onContinueAnyway && !neededPermissionSatisfied && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onContinueAnyway();
              }}
              className="w-full py-2 px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 text-[11px] font-bold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer transition-colors"
            >
              Continue with Android System Picker Anyway
            </button>
          )}
        </div>
      }
    >
      <NativePermissionsChecklist
        rows={rows}
        allGranted={allGranted}
        anyPermanentlyDenied={anyPermanentlyDenied}
        requestedOnce={requestedOnce}
        highlightedPermission={targetPermission}
        contextReason={contextReason}
        onVerifyClipboard={handleVerifyClipboard}
        onTestNotification={handleTestNotification}
        onRequestSingle={(key) => handleGrantAll(key)}
      />
    </FloatingModal>
  );
};

export default NativePermissionsModal;
