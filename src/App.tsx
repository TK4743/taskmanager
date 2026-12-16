import React, { Suspense } from 'react';
import { ToastProvider } from './context';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ViewLoadingFallback } from './components/common/ViewLoadingFallback';
import { lazyWithRetry } from './components/common/helpers';
import { useAppData } from './hooks/useAppData';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { Footer } from './components/layout/Footer';
import { MobileBottomNav } from './components/layout/MobileBottomNav';
import { NetworkStatusBanner } from './components/layout/NetworkStatusBanner';
import { ToastContainer } from './components/ui/Toast';
import { AuthView } from './modules/auth/AuthView';
import { ViewRouter } from './modules/ViewRouter';
import { GlobalModals } from './components/modals/GlobalModals';
import { LegalSupportModal } from './components/modals/LegalSupportModal';
import { NativePermissionsModal } from './components/modals/NativePermissionsModal';
import { canAccessView, getDefaultViewForUser } from './lib/rbac';
import {
  isNativeCapacitorApp,
  getNativePermissionsStatus,
  type NativePermissionFallbackOptions,
  type NativePermissionKey,
} from './utils/nativeRuntime';

const PublicStudentPortfolioView = lazyWithRetry(() => import('./modules/portfolio/PublicStudentPortfolioView'));

function AppContent() {
  const app = useAppData();
  const [permissionModalState, setPermissionModalState] = React.useState<{
    isOpen: boolean;
    reason: string | null;
    requiredPermission: NativePermissionKey;
    onContinueAnyway: (() => void) | null;
  }>({
    isOpen: false,
    reason: null,
    requiredPermission: 'all',
    onContinueAnyway: null,
  });

  const openPermissionsModal = React.useCallback(
    (options?: NativePermissionFallbackOptions) => {
      setPermissionModalState({
        isOpen: true,
        reason: options?.reason || null,
        requiredPermission: options?.requiredPermission || 'all',
        onContinueAnyway: options?.onContinueAnyway || null,
      });
    },
    []
  );

  const closePermissionsModal = React.useCallback(() => {
    setPermissionModalState((prev) => ({
      ...prev,
      isOpen: false,
      onContinueAnyway: null,
    }));
  }, []);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<NativePermissionFallbackOptions>).detail;
      openPermissionsModal(detail);
    };
    window.addEventListener('itvault-open-permissions-modal', handler);
    return () => window.removeEventListener('itvault-open-permissions-modal', handler);
  }, [openPermissionsModal]);

  React.useEffect(() => {
    if (!isNativeCapacitorApp() || !app.token || !app.user) return;
    if (localStorage.getItem('itvault_apk_perm_prompted_v1') === '1') return;
    const status = getNativePermissionsStatus();
    if (status.allRequiredGranted) return;

    const timer = window.setTimeout(() => {
      try {
        localStorage.setItem('itvault_apk_perm_prompted_v1', '1');
      } catch {
        // Ignore localStorage write errors
      }
      openPermissionsModal();
    }, 650);

    return () => window.clearTimeout(timer);
  }, [app.token, app.user, openPermissionsModal]);

  // Public Student Portfolio View
  if (app.view === 'public-portfolio' && app.publicPortfolioRegNo) {
    return (
      <Suspense fallback={<ViewLoadingFallback />}>
        <PublicStudentPortfolioView
          regNo={app.publicPortfolioRegNo}
          onBackToApp={() => app.setView('dashboard')}
        />
      </Suspense>
    );
  }

  // Unauthenticated Auth Screen
  if (!app.token || !app.user) {
    return (
      <div className="min-h-screen bg-zinc-50 flex flex-col justify-center">
        <NetworkStatusBanner />
        <div id="app-logo-slot" className="logo-container" aria-label="Company Logo Slot"></div>
        <AuthView
          onLoginSuccess={(tok, usr) => {
            app.setToken(tok);
            app.setUser(usr);
            try {
              localStorage.setItem('token', tok);
              localStorage.setItem('user', JSON.stringify(usr));
            } catch {}
            const nextView =
              app.view && app.view !== 'dashboard' && canAccessView(usr, app.view)
                ? app.view
                : getDefaultViewForUser(usr);
            app.setView(nextView);
          }}
          onToast={app.addToast}
        />
        <LegalSupportModal
          isOpen={Boolean(app.footerModal)}
          type={app.footerModal}
          onClose={() => app.setFooterModal(null)}
        />
        <ToastContainer toasts={app.toasts} removeToast={app.removeToast} />
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] w-full overflow-hidden bg-white dark:bg-[#09090b]">
      <Sidebar
        view={app.view}
        setView={app.setView}
        user={app.user}
        isAdmin={app.isAdmin}
        isHOD={app.isHOD}
        isAdvisor={app.isAdvisor}
        isStudent={app.isStudent}
        isCoordinator={app.isCoordinator}
        isFaculty={app.isFaculty}
        isIndustry={app.isIndustry}
        isDesktopSidebarOpen={app.isDesktopSidebarOpen}
        isMobileSidebarOpen={app.isMobileSidebarOpen}
        setIsMobileSidebarOpen={app.setIsMobileSidebarOpen}
        handleLogout={app.handleLogout}
        pendingIndustryList={app.pendingIndustryList}
        pendingVerificationCount={app.pendingVerificationCount}
        fetchNotices={app.fetchNotices}
      />

      <div className="flex-1 flex flex-col min-w-0 h-[100dvh]">
        <Header
          view={app.view}
          isIndustry={app.isIndustry}
          codingPlatformTab={app.codingPlatformTab}
          isAdmin={app.isAdmin}
          isHOD={app.isHOD}
          isAdvisor={app.isAdvisor}
          isCoordinator={app.isCoordinator}
          isStudent={app.isStudent}
          user={app.user}
          notifications={app.notifications}
          showNotifications={app.showNotifications}
          setShowNotifications={app.setShowNotifications}
          notificationDropdownRef={app.notificationDropdownRef}
          markNotificationsRead={app.markNotificationsRead}
          markSingleNotificationRead={app.markSingleNotificationRead}
          handleRespondInvitation={app.handleRespondInvitation}
          myInvitations={app.myInvitations}
          handleToggleSidebar={app.handleToggleSidebar}
          isMobileSidebarOpen={app.isMobileSidebarOpen}
          isDesktopSidebarOpen={app.isDesktopSidebarOpen}
          setShowExportModal={app.setShowExportModal}
          setShowTelegramLinkModal={app.setShowTelegramLinkModal}
        />

        <NetworkStatusBanner onReconnect={() => app.fetchInitialData()} />

        <main className="flex-1 min-h-0 relative bg-[#F5F5F4] dark:bg-[#0f0f12] overflow-y-auto flex flex-col pb-20 lg:pb-0">
          <div className="flex-1 w-full flex flex-col">
            <ErrorBoundary fallbackTitle="Portal View Error">
              <Suspense fallback={<ViewLoadingFallback />}>
                <ViewRouter app={app} />
              </Suspense>
            </ErrorBoundary>
          </div>

          <Footer onShowModal={(modalType) => app.setFooterModal(modalType)} />
        </main>
      </div>

      <MobileBottomNav
        currentView={app.view}
        onSelectView={app.setView}
        user={app.user}
        pendingVerificationCount={app.pendingVerificationCount}
        pendingIndustryCount={app.pendingIndustryList?.length || 0}
        onLogout={app.handleLogout}
        onOpenTelegramModal={() => app.setShowTelegramLinkModal(true)}
        onOpenLegalModal={(modalType) => app.setFooterModal(modalType)}
        onOpenPermissionsModal={
          isNativeCapacitorApp() ? () => openPermissionsModal() : undefined
        }
      />

      <GlobalModals app={app} />
      <NativePermissionsModal
        isOpen={permissionModalState.isOpen}
        onClose={closePermissionsModal}
        onToast={app.addToast}
        contextReason={permissionModalState.reason}
        highlightedPermission={permissionModalState.requiredPermission}
        onContinueAnyway={permissionModalState.onContinueAnyway}
      />
      <ToastContainer toasts={app.toasts} removeToast={app.removeToast} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AppContent />
      </ToastProvider>
    </ErrorBoundary>
  );
}
