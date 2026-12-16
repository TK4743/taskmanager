import type { User } from '../types';

export interface RoleFlags {
  isAdmin: boolean;
  isHOD: boolean;
  isAdvisor: boolean;
  isStudent: boolean;
  isCoordinator: boolean;
  isFaculty: boolean;
  isIndustry: boolean;
  isIndustryGuest: boolean;
}

const VIEW_ALIASES: Record<string, string> = {
  'coding-progress': 'leetcode-targets',
  coding_progress: 'leetcode-targets',
  leetcode_targets: 'leetcode-targets',
  verification: 'verifications',
  assessment: 'skill-assessment',
  assessments: 'skill-assessment',
  placement: 'placement-readiness',
  'placement-rating': 'placement-readiness',
  boost: 'placement-readiness',
  'boost-readiness': 'placement-readiness',
  'teaching-hub': 'live-teaching-hub',
  'coding-tests': 'student-coding-assessments',
  'skill-gap': 'skill-gap-analyzer',
  analyzer: 'skill-gap-analyzer',
  'progress-analyzer': 'skill-gap-analyzer',
  'skill-heatmap': 'institutional-skill-heatmap',
  heatmap: 'institutional-skill-heatmap',
  sources: 'feature-comparison',
  'industry-portal': 'industry-dashboard',
};

/**
 * Resolve any route/tab alias to its canonical view identifier.
 */
export function canonicalizeViewId(view: string): string {
  const key = (view || 'dashboard').trim().toLowerCase();
  return VIEW_ALIASES[key] || key || 'dashboard';
}

/**
 * Derive normalized RBAC role flags from a user object.
 */
export function getRoleFlags(user: User | null | undefined): RoleFlags {
  const role = user?.role;
  const isAdmin = role === 'SUPREME_ADMIN';
  const isHOD = role === 'HOD';
  const isAdvisor = role === 'CLASS_ADVISOR';
  const isStudent = role === 'STUDENT';
  const isCoordinator = Boolean(role === 'STUDENT' && user?.is_coordinator);
  const isFaculty = role === 'FACULTY' || role === 'STAFF';
  const isIndustryGuest = role === 'INDUSTRY_GUEST';
  const isIndustry = role === 'INDUSTRY' || isIndustryGuest;
  return {
    isAdmin,
    isHOD,
    isAdvisor,
    isStudent,
    isCoordinator,
    isFaculty,
    isIndustry,
    isIndustryGuest,
  };
}

/**
 * Default landing view for a logged-in user based on role.
 */
export function getDefaultViewForUser(user: User | null | undefined): string {
  const { isIndustry } = getRoleFlags(user);
  return isIndustry ? 'industry-dashboard' : 'dashboard';
}

const VIEW_PERMISSION_RULES: Record<string, (flags: RoleFlags) => boolean> = {
  'public-portfolio': () => true,
  'feature-comparison': () => true,
  privacy: () => true,
  terms: () => true,
  support: () => true,
  settings: () => true,

  dashboard: f => !f.isIndustry,
  tasks: f => !f.isIndustry,
  'notice-board': f => !f.isIndustry,
  'leetcode-targets': f => !f.isIndustry,
  'live-teaching-hub': f => !f.isIndustry,
  'placement-readiness': f =>
    f.isStudent || f.isAdvisor || f.isHOD || f.isAdmin || (f.isIndustry && !f.isIndustryGuest),

  // Student-only academic views (Coordinators are still STUDENTs)
  submissions: f => f.isStudent || f.isCoordinator,
  profile: f => f.isStudent,
  opportunities: f => f.isStudent,
  'student-coding-assessments': f => f.isStudent,
  'skill-gap-analyzer': f => f.isStudent,
  'skill-assessment': f => f.isStudent || f.isAdvisor || f.isHOD || f.isAdmin,

  // Verification / Management
  verifications: f => f.isAdmin || f.isHOD || f.isAdvisor || f.isCoordinator || f.isFaculty,
  users: f => f.isAdmin || f.isHOD || f.isAdvisor || f.isCoordinator || f.isFaculty || f.isIndustry,
  'my-class': f => f.isAdvisor,
  classes: f => f.isAdmin || f.isHOD,
  departments: f => f.isAdmin,
  'industry-approvals': f => f.isAdmin || f.isHOD,
  'institutional-skill-heatmap': f => f.isAdmin || f.isHOD || f.isAdvisor || f.isFaculty,

  // Industry portal routes
  'industry-dashboard': f => f.isIndustry || f.isAdmin || f.isHOD,
  'industry-postings': f => f.isIndustry || f.isAdmin || f.isHOD,
  'industry-applications': f => f.isIndustry || f.isAdmin || f.isHOD,
  'industry-coding-assessments': f => f.isIndustry || f.isAdmin || f.isHOD,
  'industry-reports': f => f.isIndustry || f.isAdmin || f.isHOD,
  'industry-profile': f => f.isIndustry || f.isAdmin || f.isHOD,
};

/**
 * Determine whether the given user is authorized to render a frontend view.
 */
export function canAccessView(user: User | null | undefined, view: string): boolean {
  const canonicalView = canonicalizeViewId(view);
  if (canonicalView === 'public-portfolio') return true;
  if (!user) return false;
  const flags = getRoleFlags(user);
  const check = VIEW_PERMISSION_RULES[canonicalView];
  if (!check) return !flags.isIndustry;
  return check(flags);
}
