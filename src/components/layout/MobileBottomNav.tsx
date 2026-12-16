import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  LayoutDashboard,
  ClipboardList,
  Code2,
  Terminal,
  TrendingUp,
  MoreHorizontal,
  Users,
  UserCog,
  UserCheck,
  UserSearch,
  ShieldCheck,
  FileSearch,
  FileBarChart,
  Landmark,
  Building2,
  Layers,
  BarChart3,
  Briefcase,
  FileText,
  FileCheck2,
  Megaphone,
  Sparkles,
  Zap,
  Radio,
  Target,
  Building,
  Settings,
  LogOut,
  User,
  GraduationCap,
  Search,
  X,
  Send,
  CheckCircle2,
  Shield,
  HelpCircle,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { FloatingModal } from '../modals/FloatingModal';
import {
  buildMobileNavigationPlan,
  matchesNavView,
  NAV_GROUP_LABELS,
  type MobileNavItemDef,
  type NavGroupId,
} from '../../config/navigationConfig';
import type { User as UserType } from '../../types';

export interface MobileBottomNavProps {
  currentView: string;
  onSelectView: (view: string) => void;
  user: UserType | null;
  pendingVerificationCount?: number;
  pendingIndustryCount?: number;
  onLogout: () => void;
  onOpenTelegramModal?: () => void;
  onOpenLegalModal?: (type: 'PRIVACY' | 'TERMS' | 'SUPPORT') => void;
  onOpenPermissionsModal?: () => void;
}

const GROUP_ORDER: NavGroupId[] = ['core', 'assessments', 'management', 'account'];

function renderNavIcon(iconKey: MobileNavItemDef['iconKey'], size = 20, className?: string) {
  switch (iconKey) {
    case 'dashboard':
      return <LayoutDashboard size={size} className={className} />;
    case 'tasks':
      return <ClipboardList size={size} className={className} />;
    case 'coding':
      return <Code2 size={size} className={className} />;
    case 'coding-tests':
      return <Terminal size={size} className={className} />;
    case 'notices':
      return <Megaphone size={size} className={className} />;
    case 'skill-assessment':
      return <Sparkles size={size} className={className} />;
    case 'placement':
      return <Target size={size} className={className} />;
    case 'teaching-hub':
      return <Radio size={size} className={className} />;
    case 'opportunities':
    case 'postings':
      return <Briefcase size={size} className={className} />;
    case 'skill-gap':
      return <Zap size={size} className={className} />;
    case 'heatmap':
      return <BarChart3 size={size} className={className} />;
    case 'industry-approvals':
      return <UserCheck size={size} className={className} />;
    case 'departments':
      return <Landmark size={size} className={className} />;
    case 'classes':
      return <Layers size={size} className={className} />;
    case 'my-class':
    case 'students':
      return <GraduationCap size={size} className={className} />;
    case 'user-cog':
      return <UserCog size={size} className={className} />;
    case 'candidates':
      return <UserSearch size={size} className={className} />;
    case 'users':
      return <Users size={size} className={className} />;
    case 'verifications':
      return <ShieldCheck size={size} className={className} />;
    case 'audit-proofs':
      return <FileSearch size={size} className={className} />;
    case 'submissions':
      return <FileCheck2 size={size} className={className} />;
    case 'profile':
      return <User size={size} className={className} />;
    case 'settings':
      return <Settings size={size} className={className} />;
    case 'applications':
      return <FileText size={size} className={className} />;
    case 'reports':
      return <FileBarChart size={size} className={className} />;
    case 'company-profile':
      return <Building size={size} className={className} />;
    case 'more':
    default:
      return <MoreHorizontal size={size} className={className} />;
  }
}

export const MobileBottomNav: React.FC<MobileBottomNavProps> = ({
  currentView,
  onSelectView,
  user,
  pendingVerificationCount = 0,
  pendingIndustryCount = 0,
  onLogout,
  onOpenTelegramModal,
  onOpenLegalModal,
  onOpenPermissionsModal,
}) => {
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const pushedHistoryRef = useRef(false);

  const role = user?.role || 'STUDENT';
  const isCoordinator = Boolean(role === 'STUDENT' && user?.is_coordinator);
  const isAdvisor = role === 'CLASS_ADVISOR';
  const isFaculty = role === 'FACULTY' || role === 'STAFF';
  const isHOD = role === 'HOD';
  const isAdmin = role === 'SUPREME_ADMIN';
  const isIndustry = role === 'INDUSTRY' || role === 'INDUSTRY_GUEST';
  const isStudentOnly = role === 'STUDENT' && !user?.is_coordinator;

  const getRoleDisplayName = () => {
    if (isAdmin) return 'Supreme Admin';
    if (isHOD) return 'Head of Department';
    if (isCoordinator) return 'Student Coordinator';
    if (isAdvisor) return 'Class Advisor';
    if (isFaculty) return 'Faculty / Staff';
    if (isIndustry) return 'Corporate HR';
    return 'Student';
  };

  const navPlan = useMemo(
    () =>
      buildMobileNavigationPlan(user, {
        pendingVerificationCount,
        pendingIndustryCount,
      }),
    [user, pendingVerificationCount, pendingIndustryCount]
  );

  const primaryHasActive = navPlan.primaryItems.some(
    (item) => !item.isMore && matchesNavView(item, currentView)
  );
  const secondaryHasActive = navPlan.secondaryModules.some((item) =>
    matchesNavView(item, currentView)
  );

  // Android hardware / gesture Back button closes Options sheet cleanly instead of exiting
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isMoreOpen && !pushedHistoryRef.current) {
      window.history.pushState({ vsbecOptionsOpen: true }, '');
      pushedHistoryRef.current = true;
    }

    const handlePopState = () => {
      if (pushedHistoryRef.current) {
        pushedHistoryRef.current = false;
        setIsMoreOpen(false);
        setSearchQuery('');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [isMoreOpen]);

  // Dismiss via X button / backdrop / Escape: pop the synthetic Options history marker cleanly
  const dismissOptionsSheet = () => {
    setIsMoreOpen(false);
    setSearchQuery('');
    if (pushedHistoryRef.current && typeof window !== 'undefined') {
      pushedHistoryRef.current = false;
      if (window.history.state?.vsbecOptionsOpen) {
        window.history.back();
      }
    }
  };

  // Selecting a module, dock tab, modal or logout MUST NOT enqueue async window.history.back(),
  // otherwise popstate fires milliseconds later and reverts useAppData back to the previous view.
  const commitOptionsAction = (changesRoute: boolean) => {
    pushedHistoryRef.current = false;
    setIsMoreOpen(false);
    setSearchQuery('');
    if (!changesRoute && typeof window !== 'undefined' && window.history.state?.vsbecOptionsOpen) {
      const nextState = { ...window.history.state };
      delete nextState.vsbecOptionsOpen;
      window.history.replaceState(nextState, '', window.location.href);
    }
  };

  const filteredSecondary = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return navPlan.secondaryModules;
    return navPlan.secondaryModules.filter((m) => {
      const title = (m.shortLabel || m.label).toLowerCase();
      return title.includes(q) || m.description.toLowerCase().includes(q);
    });
  }, [navPlan.secondaryModules, searchQuery]);

  const groupedModules = useMemo(() => {
    return GROUP_ORDER.map((groupId) => ({
      groupId,
      title: NAV_GROUP_LABELS[groupId],
      items: filteredSecondary.filter((item) => item.group === groupId),
    })).filter((g) => g.items.length > 0);
  }, [filteredSecondary]);

  const isAcademicStudent = isStudentOnly || isCoordinator;

  return (
    <>
      {/* Fixed Bottom Navigation Dock (< 1024px) */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="fixed bottom-0 inset-x-0 z-40 lg:hidden bg-white/95 dark:bg-[#121217]/95 backdrop-blur-lg border-t border-zinc-200/90 dark:border-zinc-800/90 shadow-[0_-4px_24px_rgba(0,0,0,0.06)] px-1.5 py-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-5 items-center max-w-lg mx-auto">
          {navPlan.primaryItems.map((item) => {
            const isActive = item.isMore
              ? isMoreOpen || (!primaryHasActive && secondaryHasActive)
              : matchesNavView(item, currentView);
            const numericBadge = item.numericBadge || 0;
            const hasBadge = numericBadge > 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.isMore) {
                    setIsMoreOpen(true);
                  } else if (item.view) {
                    if (isMoreOpen) commitOptionsAction(item.view !== currentView);
                    onSelectView(item.view);
                  }
                }}
                className={cn(
                  'relative flex flex-col items-center justify-center min-h-[48px] py-1 px-1 rounded-2xl transition-all duration-200 select-none active:scale-95 group cursor-pointer',
                  isActive
                    ? 'text-zinc-950 dark:text-white'
                    : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                )}
                aria-label={item.label}
                aria-expanded={item.isMore ? isMoreOpen : undefined}
              >
                {isActive && (
                  <motion.div
                    layoutId="mobileNavActivePill"
                    className="absolute inset-x-1 inset-y-0.5 bg-zinc-100 dark:bg-zinc-800/90 rounded-xl -z-10"
                    transition={{ type: 'spring', damping: 25, stiffness: 350 }}
                  />
                )}

                <div className="relative flex items-center justify-center w-7 h-7">
                  {renderNavIcon(item.iconKey, 20)}

                  {hasBadge && (
                    <span className="absolute -top-1 -right-2 min-w-[18px] h-[18px] px-1 bg-rose-500 text-[10px] font-black text-white rounded-full flex items-center justify-center border-2 border-white dark:border-[#121217] shadow-xs">
                      {numericBadge > 99 ? '99+' : numericBadge}
                    </span>
                  )}
                </div>

                <span
                  className={cn(
                    'text-[10px] tracking-tight mt-0.5 truncate max-w-full leading-tight',
                    isActive ? 'font-black' : 'font-semibold'
                  )}
                >
                  {item.label}
                </span>

                {isActive && (
                  <span className="w-1 h-1 bg-zinc-900 dark:bg-zinc-100 rounded-full mt-0.5" />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Redesigned Categorized Mobile "Options" Menu Sheet */}
      <FloatingModal
        isOpen={isMoreOpen}
        onClose={dismissOptionsSheet}
        title="Options & Modules"
        description={`${getRoleDisplayName()} • Quick access launcher`}
        icon={<GraduationCap size={22} className="text-indigo-600 dark:text-indigo-400" />}
        maxWidth="lg"
      >
        <div className="space-y-4">
          {/* Compact User Identity Card */}
          <div className="p-3.5 bg-zinc-50 dark:bg-[#181820] rounded-2xl border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-full bg-indigo-600 text-white font-black text-sm flex items-center justify-center shrink-0 shadow-xs">
                {(user?.full_name || 'U').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-zinc-900 dark:text-white truncate">
                  {user?.full_name || 'User'}
                </p>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                  {user?.register_number ? `${user.register_number} · ` : ''}
                  {user?.email}
                </p>
              </div>
            </div>
            <div className="flex flex-col items-end gap-1 shrink-0">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800">
                {getRoleDisplayName()}
              </span>
              {isAcademicStudent && onOpenTelegramModal && (
                <button
                  type="button"
                  onClick={() => {
                    commitOptionsAction(false);
                    onOpenTelegramModal();
                  }}
                  className={cn(
                    'inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border cursor-pointer transition',
                    user?.telegram_chat_id
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                      : 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800'
                  )}
                >
                  {user?.telegram_chat_id ? (
                    <>
                      <CheckCircle2 size={10} /> Telegram On
                    </>
                  ) : (
                    <>
                      <Send size={10} /> Link Telegram
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Quick Module Filter for Large Roles */}
          {navPlan.secondaryModules.length >= 6 && (
            <div className="relative">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400 pointer-events-none"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search menu options..."
                aria-label="Search menu options"
                className="w-full pl-10 pr-9 py-2.5 rounded-xl bg-zinc-50 dark:bg-[#181820] border border-zinc-200 dark:border-zinc-800 text-base md:text-sm font-medium text-zinc-900 dark:text-white placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-lg cursor-pointer"
                  aria-label="Clear search"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          )}

          {/* Categorized 2-Column App-Grid Tiles */}
          {groupedModules.length === 0 ? (
            <div className="py-8 text-center text-xs font-semibold text-zinc-400">
              No menu options match &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            <div className="space-y-4">
              {groupedModules.map((group) => (
                <div key={group.groupId} className="space-y-2">
                  <p className="text-[11px] font-extrabold text-zinc-400 dark:text-zinc-500 uppercase tracking-wider px-1">
                    {group.title}
                  </p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {group.items.map((module) => {
                      const isActive = matchesNavView(module, currentView);
                      const displayLabel = module.shortLabel || module.label;

                      return (
                        <button
                          key={module.id}
                          type="button"
                          onClick={() => {
                            commitOptionsAction(module.view !== currentView);
                            onSelectView(module.view);
                          }}
                          className={cn(
                            'relative min-h-[72px] p-3 rounded-2xl border text-left flex flex-col justify-between gap-2 transition-all active:scale-[0.98] cursor-pointer',
                            isActive
                              ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 border-zinc-900 dark:border-white shadow-sm'
                              : 'bg-white dark:bg-[#16161d] hover:bg-zinc-50 dark:hover:bg-[#1e1e28] text-zinc-900 dark:text-zinc-100 border-zinc-200/90 dark:border-zinc-800'
                          )}
                        >
                          <div className="flex items-start justify-between gap-2 w-full">
                            <div
                              className={cn(
                                'w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border',
                                isActive
                                  ? 'bg-white/15 dark:bg-zinc-900/10 border-white/20 dark:border-zinc-900/20 text-white dark:text-zinc-900'
                                  : 'bg-zinc-50 dark:bg-[#1e1e28] border-zinc-200/70 dark:border-zinc-800'
                              )}
                            >
                              {renderNavIcon(
                                module.iconKey,
                                18,
                                isActive ? undefined : module.colorClass
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {module.tag && (
                                <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 leading-none uppercase tracking-tight">
                                  {module.tag}
                                </span>
                              )}
                              {module.badge !== undefined && (
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-rose-500 text-white leading-none shadow-2xs">
                                  {module.badge}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="min-w-0">
                            <span className="text-xs font-extrabold block truncate leading-tight">
                              {displayLabel}
                            </span>
                            <span
                              className={cn(
                                'text-[10px] block line-clamp-2 mt-0.5 font-medium leading-snug',
                                isActive
                                  ? 'text-white/75 dark:text-zinc-600'
                                  : 'text-zinc-500 dark:text-zinc-400'
                              )}
                            >
                              {module.description}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* App Permissions, Legal Shortcuts & Logout */}
          <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-2.5">
            {onOpenPermissionsModal && (
              <button
                type="button"
                onClick={() => {
                  commitOptionsAction(false);
                  onOpenPermissionsModal();
                }}
                className="w-full py-2.5 px-3 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 text-xs font-extrabold flex items-center justify-center gap-2 hover:bg-indigo-100/70 dark:hover:bg-indigo-950/50 transition-colors cursor-pointer"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
                App Permissions &amp; Access
              </button>
            )}
            {onOpenLegalModal && (
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    commitOptionsAction(true);
                    onOpenLegalModal('PRIVACY');
                  }}
                  className="py-2 px-2.5 rounded-xl bg-zinc-50 hover:bg-zinc-100 dark:bg-[#181820] dark:hover:bg-[#22222c] border border-zinc-200/80 dark:border-zinc-800 text-[11px] font-bold text-zinc-600 dark:text-zinc-300 flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Shield size={12} /> Privacy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    commitOptionsAction(true);
                    onOpenLegalModal('TERMS');
                  }}
                  className="py-2 px-2.5 rounded-xl bg-zinc-50 hover:bg-zinc-100 dark:bg-[#181820] dark:hover:bg-[#22222c] border border-zinc-200/80 dark:border-zinc-800 text-[11px] font-bold text-zinc-600 dark:text-zinc-300 flex items-center justify-center gap-1 cursor-pointer"
                >
                  <FileText size={12} /> Terms
                </button>
                <button
                  type="button"
                  onClick={() => {
                    commitOptionsAction(true);
                    onOpenLegalModal('SUPPORT');
                  }}
                  className="py-2 px-2.5 rounded-xl bg-zinc-50 hover:bg-zinc-100 dark:bg-[#181820] dark:hover:bg-[#22222c] border border-zinc-200/80 dark:border-zinc-800 text-[11px] font-bold text-zinc-600 dark:text-zinc-300 flex items-center justify-center gap-1 cursor-pointer"
                >
                  <HelpCircle size={12} /> Support
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                commitOptionsAction(true);
                onLogout();
              }}
              className="w-full py-3 px-4 rounded-2xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/30 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 text-xs font-black transition-colors flex items-center justify-center gap-2 border border-rose-200/60 dark:border-rose-900/40 cursor-pointer"
            >
              <LogOut size={16} />
              <span>Log Out of Session</span>
            </button>
          </div>
        </div>
      </FloatingModal>
    </>
  );
};

export default MobileBottomNav;
