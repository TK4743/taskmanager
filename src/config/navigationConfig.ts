import { FEATURE_FLAGS } from '../config';
import { canAccessView, canonicalizeViewId, getRoleFlags } from '../lib/rbac';
import type { User } from '../types';

export type NavGroupId = 'core' | 'assessments' | 'management' | 'account';

export interface NavBadgeCounts {
  pendingVerificationCount?: number;
  pendingIndustryCount?: number;
}

export interface MobileNavItemDef {
  id: string;
  label: string;
  shortLabel?: string;
  description: string;
  view: string;
  aliases?: readonly string[];
  iconKey:
    | 'dashboard'
    | 'tasks'
    | 'coding'
    | 'notices'
    | 'skill-assessment'
    | 'placement'
    | 'teaching-hub'
    | 'opportunities'
    | 'coding-tests'
    | 'skill-gap'
    | 'heatmap'
    | 'industry-approvals'
    | 'departments'
    | 'classes'
    | 'my-class'
    | 'users'
    | 'user-cog'
    | 'students'
    | 'candidates'
    | 'verifications'
    | 'audit-proofs'
    | 'submissions'
    | 'profile'
    | 'settings'
    | 'postings'
    | 'applications'
    | 'reports'
    | 'company-profile'
    | 'more';
  colorClass?: string;
  group: NavGroupId;
  badge?: string | number;
  numericBadge?: number;
  tag?: string;
  isMore?: boolean;
}

export const NAV_GROUP_LABELS: Record<NavGroupId, string> = {
  core: 'Core & Daily Work',
  assessments: 'Assessments & Career',
  management: 'Administration & Governance',
  account: 'Account & System',
};

export const HEADER_VIEW_TITLES: Record<string, string> = {
  dashboard: 'Dashboard',
  tasks: 'Tasks',
  verifications: 'Verification',
  verification: 'Verification',
  submissions: 'My Submissions',
  'notice-board': 'Notice Board',
  'skill-assessment': 'Skill Assessment',
  assessment: 'Skill Assessment',
  assessments: 'Skill Assessment',
  'student-coding-assessments': 'Coding Assessments',
  'placement-readiness': 'Placement Rating',
  placement: 'Placement Rating',
  'placement-rating': 'Placement Rating',
  'live-teaching-hub': 'Live Teaching Hub',
  'teaching-hub': 'Live Teaching Hub',
  opportunities: 'Opportunities',
  'skill-gap-analyzer': 'Skill Gap AI',
  analyzer: 'Progress Analyzer',
  'institutional-skill-heatmap': 'Skill Heatmap',
  departments: 'Departments',
  classes: 'Classes & Sections',
  'my-class': 'My Class',
  users: 'User Management',
  'industry-approvals': 'Industry Partners',
  profile: 'My Profile',
  settings: 'Settings',
  'industry-dashboard': 'Corporate Hiring & Assessments',
  'industry-portal': 'Corporate Hiring & Assessments',
  'industry-postings': 'Job Postings',
  'industry-applications': 'Candidate Applications',
  'industry-coding-assessments': 'Coding Assessments',
  'industry-reports': 'HR Reports',
  'industry-profile': 'Company Profile',
};

export function getHeaderTitle(
  view: string,
  isIndustry: boolean,
  codingPlatformTab = 'LEETCODE',
  user?: User | null
): string {
  const canonical = canonicalizeViewId(view);
  if (isIndustry) {
    if (canonical === 'dashboard' || canonical === 'industry-dashboard') {
      return 'Corporate Hiring & Assessments';
    }
    if (canonical === 'users') return 'Candidate Talent Pool';
    if (canonical === 'settings') return 'Account Settings';
  }
  if (canonical === 'verifications') {
    const flags = getRoleFlags(user);
    if (flags.isFaculty) return 'Proof Audits';
  }
  if (canonical === 'users') {
    const flags = getRoleFlags(user);
    if (flags.isAdmin) return 'User Management';
    if (flags.isHOD) return 'Advisors & Students';
    if (flags.isAdvisor || flags.isCoordinator || flags.isFaculty) return 'Students';
  }
  if (canonical === 'leetcode-targets') {
    if (codingPlatformTab === 'LEETCODE') return 'LeetCode';
    if (codingPlatformTab === 'GITHUB') return 'GitHub';
    return 'Coding Progress';
  }
  if (HEADER_VIEW_TITLES[canonical]) return HEADER_VIEW_TITLES[canonical];
  if (HEADER_VIEW_TITLES[view]) return HEADER_VIEW_TITLES[view];
  return view.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function matchesNavView(item: Pick<MobileNavItemDef, 'view' | 'aliases'>, currentView: string): boolean {
  if (!currentView || !item.view) return false;
  const canonicalItem = canonicalizeViewId(item.view);
  const canonicalCurrent = canonicalizeViewId(currentView);
  if (canonicalItem === canonicalCurrent || item.view === currentView) return true;
  return Boolean(item.aliases && (item.aliases.includes(currentView) || item.aliases.includes(canonicalCurrent)));
}

export function getRoleDisplayName(user: User | null | undefined): string {
  const f = getRoleFlags(user);
  if (f.isAdmin) return 'Supreme Admin';
  if (f.isHOD) return 'Head of Department';
  if (f.isAdvisor) return 'Class Advisor';
  if (f.isFaculty) return 'Faculty / Staff';
  if (f.isCoordinator) return 'Student Coordinator';
  if (f.isIndustry) return 'Corporate HR';
  return 'Student';
}

export interface RoleNavigationPlan {
  roleDisplayName: string;
  primaryItems: MobileNavItemDef[];
  secondaryModules: MobileNavItemDef[];
  hiddenBadgeCount: number;
}

export function buildMobileNavigationPlan(
  user: User | null | undefined,
  counts: NavBadgeCounts = {}
): RoleNavigationPlan {
  const flags = getRoleFlags(user);
  const pendingVerify = Math.max(0, Number(counts.pendingVerificationCount) || 0);
  const pendingIndustry = Math.max(0, Number(counts.pendingIndustryCount) || 0);
  const isRegularStudent = flags.isStudent && !flags.isCoordinator;

  const catalog: Record<string, MobileNavItemDef> = {
    dashboard: {
      id: 'home',
      label: flags.isHOD || flags.isAdmin ? 'Overview' : 'Home',
      description: 'Role KPIs, schedule & activity overview',
      view: 'dashboard',
      iconKey: 'dashboard',
      colorClass: 'text-blue-500',
      group: 'core',
    },
    tasks: {
      id: 'tasks',
      label: 'Tasks',
      description:
        flags.isStudent && !flags.isCoordinator
          ? 'View deadlines & upload submission proofs'
          : 'Create, track & manage academic tasks',
      view: 'tasks',
      iconKey: 'tasks',
      colorClass: 'text-indigo-500',
      group: 'core',
    },
    'notice-board': {
      id: 'notices',
      label: 'Notice Board',
      description: 'Institutional announcements and urgent alerts',
      view: 'notice-board',
      iconKey: 'notices',
      colorClass: 'text-rose-500',
      group: 'core',
    },
    submissions: {
      id: 'submissions',
      label: 'Proofs',
      shortLabel: 'My Submissions',
      description: 'Uploaded proof ledgers & verification states',
      view: 'submissions',
      iconKey: 'submissions',
      colorClass: 'text-teal-500',
      group: 'core',
    },
    'leetcode-targets': {
      id: 'coding',
      label: 'Coding',
      shortLabel: 'Coding Progress',
      description: 'Daily & weekly LeetCode and GitHub trackers',
      view: 'leetcode-targets',
      aliases: ['coding-progress'],
      iconKey: 'coding',
      colorClass: 'text-amber-500',
      group: 'core',
    },
    'skill-gap-analyzer': {
      id: 'skill-gap',
      label: 'Progress',
      shortLabel: 'Skill Gap AI',
      description: 'Competency gap matrix & learning roadmap',
      view: 'skill-gap-analyzer',
      iconKey: 'skill-gap',
      colorClass: 'text-amber-500',
      group: 'assessments',
    },
    'skill-assessment': {
      id: 'skill-assessment',
      label: 'Assessments',
      shortLabel: 'Skill Assessments',
      description:
        flags.isHOD || flags.isAdmin || flags.isAdvisor
          ? 'Manage tracks, questions & class score analytics'
          : 'Cannot take test on mobile · Use Laptop to attend',
      view: 'skill-assessment',
      aliases: ['assessment', 'assessments'],
      iconKey: 'skill-assessment',
      colorClass: 'text-violet-500',
      group: 'assessments',
      tag: flags.isHOD || flags.isAdmin || flags.isAdvisor ? undefined : 'Laptop Only',
    },
    'student-coding-assessments': {
      id: 'coding-tests',
      label: 'Coding Tests',
      shortLabel: 'Coding Assessments',
      description: 'Cannot take test on mobile · Laptop required to code',
      view: 'student-coding-assessments',
      iconKey: 'coding-tests',
      colorClass: 'text-indigo-500',
      group: 'assessments',
      tag: 'Laptop Only',
    },
    'placement-readiness': {
      id: 'placement',
      label: 'Placement Rating',
      description: 'Hiring readiness score & recruiter metrics',
      view: 'placement-readiness',
      aliases: ['placement', 'placement-rating'],
      iconKey: 'placement',
      colorClass: 'text-cyan-500',
      group: 'assessments',
    },
    opportunities: {
      id: 'opportunities',
      label: 'Opportunities',
      description: 'Internships, hackathons & hiring drives',
      view: 'opportunities',
      iconKey: 'opportunities',
      colorClass: 'text-emerald-500',
      group: 'assessments',
    },
    'live-teaching-hub': {
      id: 'teaching-hub',
      label: 'Live Teaching Hub',
      description: 'Collaborative rooms & peer coding gateway',
      view: 'live-teaching-hub',
      aliases: ['teaching-hub'],
      iconKey: 'teaching-hub',
      colorClass: 'text-emerald-600',
      group: 'assessments',
    },
    verifications: {
      id: 'verification',
      label: flags.isFaculty ? 'Proof Audits' : 'Verify',
      shortLabel: flags.isFaculty ? 'Proof Audits' : 'Verifications',
      description: flags.isFaculty
        ? 'Inspect department proof records (read-only)'
        : 'Review & verify student proofs & team submissions',
      view: 'verifications',
      aliases: ['verification'],
      iconKey: flags.isFaculty ? 'audit-proofs' : 'verifications',
      colorClass: flags.isFaculty ? 'text-sky-600' : 'text-emerald-600',
      group: 'management',
      badge: !flags.isFaculty && pendingVerify > 0 ? pendingVerify : undefined,
      numericBadge: flags.isFaculty ? 0 : pendingVerify,
    },
    'my-class': {
      id: 'my-class',
      label: 'My Class',
      description: 'Class roster, student profiles & resume export',
      view: 'my-class',
      iconKey: 'my-class',
      colorClass: 'text-violet-500',
      group: 'management',
    },
    classes: {
      id: 'classes',
      label: 'Classes & Sections',
      description: 'Configure department classes & advisors',
      view: 'classes',
      iconKey: 'classes',
      colorClass: 'text-violet-500',
      group: 'management',
    },
    departments: {
      id: 'departments',
      label: 'Departments',
      shortLabel: 'Departments',
      description: 'Institution academic departments',
      view: 'departments',
      iconKey: 'departments',
      colorClass: 'text-violet-500',
      group: 'management',
    },
    users: {
      id: 'users',
      label: flags.isIndustry
        ? 'Candidates'
        : flags.isAdmin
          ? 'Users'
          : flags.isHOD
            ? 'Directory'
            : 'Students',
      shortLabel: flags.isIndustry
        ? 'Candidate Pool'
        : flags.isAdmin
          ? 'User Management'
          : flags.isHOD
            ? 'Advisors & Students'
            : 'Class Students',
      description: flags.isIndustry
        ? 'Browse placement talent profiles and ratings'
        : flags.isAdmin
          ? 'Manage HODs, advisors, students & passwords'
          : flags.isHOD
            ? 'Department faculty advisors & student roster'
            : flags.isAdvisor
              ? 'Approve registrations & manage class roster'
              : 'View student roster, progress & profiles',
      view: 'users',
      iconKey: flags.isIndustry
        ? 'candidates'
        : flags.isAdmin
          ? 'user-cog'
          : flags.isHOD || flags.isAdvisor
            ? 'users'
            : 'students',
      colorClass: 'text-sky-500',
      group: 'management',
    },
    'institutional-skill-heatmap': {
      id: 'heatmap',
      label: 'Heatmap',
      shortLabel: 'Skill Heatmap',
      description: 'Department & cohort skill readiness matrix',
      view: 'institutional-skill-heatmap',
      iconKey: 'heatmap',
      colorClass: 'text-pink-500',
      group: 'management',
    },
    'industry-approvals': {
      id: 'industry-approvals',
      label: 'Industry Partners',
      description: 'Approve corporate HR accounts',
      view: 'industry-approvals',
      iconKey: 'industry-approvals',
      colorClass: 'text-amber-500',
      group: 'management',
      badge: pendingIndustry > 0 ? pendingIndustry : undefined,
      numericBadge: pendingIndustry,
    },
    'industry-dashboard': {
      id: 'ind-home',
      label: 'Home',
      description: 'Recruiter overview & active pipelines',
      view: 'industry-dashboard',
      aliases: ['dashboard', 'industry-portal'],
      iconKey: 'dashboard',
      colorClass: 'text-blue-500',
      group: 'core',
    },
    'industry-postings': {
      id: 'ind-postings',
      label: 'Postings',
      description: 'Publish & manage hiring openings',
      view: 'industry-postings',
      iconKey: 'postings',
      colorClass: 'text-amber-500',
      group: 'core',
    },
    'industry-applications': {
      id: 'ind-apps',
      label: 'Apps',
      shortLabel: 'Applications',
      description: 'Screen student applications & shortlists',
      view: 'industry-applications',
      iconKey: 'applications',
      colorClass: 'text-teal-500',
      group: 'core',
    },
    'industry-coding-assessments': {
      id: 'ind-coding',
      label: 'Coding Tests',
      shortLabel: 'Coding Assessments',
      description: 'Create and review 10-question coding tests',
      view: 'industry-coding-assessments',
      iconKey: 'coding-tests',
      colorClass: 'text-emerald-500',
      group: 'assessments',
    },
    'industry-reports': {
      id: 'ind-reports',
      label: 'HR Reports',
      description: 'Export talent pipelines and assessment logs',
      view: 'industry-reports',
      iconKey: 'reports',
      colorClass: 'text-rose-500',
      group: 'assessments',
    },
    'industry-profile': {
      id: 'ind-profile',
      label: 'Company Profile',
      description: 'Corporate hiring profile & branding',
      view: 'industry-profile',
      iconKey: 'company-profile',
      colorClass: 'text-teal-500',
      group: 'account',
    },
    profile: {
      id: 'profile',
      label: 'My Profile',
      description: 'Bio, skills, resume, GitHub & LeetCode links',
      view: 'profile',
      iconKey: 'profile',
      colorClass: 'text-blue-600',
      group: 'account',
    },
    settings: {
      id: 'settings',
      label: 'Settings',
      description: 'Push notifications, password & account settings',
      view: 'settings',
      iconKey: 'settings',
      colorClass: 'text-slate-500',
      group: 'account',
    },
  };

  const isFeatureAllowed = (view: string): boolean => {
    if (view === 'placement-readiness' && !FEATURE_FLAGS.placementRating) return false;
    if (view === 'opportunities' && !FEATURE_FLAGS.opportunities) return false;
    if (view === 'student-coding-assessments' && !FEATURE_FLAGS.codingTests) return false;
    if (view === 'skill-gap-analyzer' && !FEATURE_FLAGS.skillGapAi) return false;
    if (view === 'live-teaching-hub' && !FEATURE_FLAGS.liveTeachingHub) return false;
    if (view === 'institutional-skill-heatmap' && !FEATURE_FLAGS.skillHeatmap) return false;
    return user ? canAccessView(user, view) : true;
  };

  let primaryKeys: string[];
  let orderedAllKeys: string[];

  if (flags.isIndustry) {
    primaryKeys = ['industry-dashboard', 'industry-postings', 'industry-coding-assessments', 'users'];
    orderedAllKeys = [
      'industry-dashboard',
      'industry-postings',
      'industry-applications',
      'industry-coding-assessments',
      'users',
      ...(user?.role === 'INDUSTRY' ? ['placement-readiness'] : []),
      'industry-reports',
      'industry-profile',
      'settings',
    ];
  } else if (flags.isAdmin) {
    primaryKeys = ['dashboard', 'verifications', 'departments', 'users'];
    orderedAllKeys = [
      'dashboard',
      'tasks',
      'notice-board',
      'leetcode-targets',
      'verifications',
      'departments',
      'classes',
      'users',
      'industry-approvals',
      'institutional-skill-heatmap',
      'skill-assessment',
      'placement-readiness',
      'live-teaching-hub',
      'settings',
    ];
  } else if (flags.isHOD) {
    primaryKeys = ['dashboard', 'verifications', 'users', 'institutional-skill-heatmap'];
    orderedAllKeys = [
      'dashboard',
      'tasks',
      'notice-board',
      'leetcode-targets',
      'verifications',
      'classes',
      'users',
      'industry-approvals',
      'institutional-skill-heatmap',
      'skill-assessment',
      'placement-readiness',
      'live-teaching-hub',
      'settings',
    ];
  } else if (flags.isAdvisor) {
    primaryKeys = ['dashboard', 'my-class', 'verifications', 'users'];
    orderedAllKeys = [
      'dashboard',
      'tasks',
      'notice-board',
      'leetcode-targets',
      'verifications',
      'my-class',
      'users',
      'institutional-skill-heatmap',
      'skill-assessment',
      'placement-readiness',
      'live-teaching-hub',
      'settings',
    ];
  } else if (flags.isFaculty) {
    primaryKeys = ['dashboard', 'tasks', 'leetcode-targets', 'users'];
    orderedAllKeys = [
      'dashboard',
      'tasks',
      'notice-board',
      'leetcode-targets',
      'users',
      'verifications',
      'institutional-skill-heatmap',
      'live-teaching-hub',
      'settings',
    ];
  } else if (flags.isCoordinator) {
    // Coordinator explicitly excludes institutional-skill-heatmap
    primaryKeys = ['dashboard', 'tasks', 'users', 'verifications'];
    orderedAllKeys = [
      'dashboard',
      'tasks',
      'notice-board',
      'submissions',
      'leetcode-targets',
      'verifications',
      'users',
      'skill-assessment',
      'student-coding-assessments',
      'skill-gap-analyzer',
      'placement-readiness',
      'opportunities',
      'live-teaching-hub',
      'profile',
      'settings',
    ];
  } else if (isRegularStudent) {
    primaryKeys = ['dashboard', 'tasks', 'leetcode-targets', 'submissions'];
    orderedAllKeys = [
      'dashboard',
      'tasks',
      'submissions',
      'notice-board',
      'leetcode-targets',
      'skill-assessment',
      'student-coding-assessments',
      'skill-gap-analyzer',
      'placement-readiness',
      'opportunities',
      'live-teaching-hub',
      'profile',
      'settings',
    ];
  } else {
    primaryKeys = ['dashboard', 'tasks', 'leetcode-targets', 'notice-board'];
    orderedAllKeys = ['dashboard', 'tasks', 'notice-board', 'leetcode-targets', 'settings'];
  }

  const allowedAll = orderedAllKeys
    .filter((k, idx, arr) => arr.indexOf(k) === idx && Boolean(catalog[k]) && isFeatureAllowed(k))
    .map((k) => catalog[k]);

  let primary = primaryKeys
    .filter((k, idx, arr) => arr.indexOf(k) === idx && Boolean(catalog[k]) && isFeatureAllowed(k))
    .map((k) => catalog[k]);

  // If a feature-flagged primary tab was disabled, backfill from allowedAll without duplicates
  if (primary.length < 4) {
    for (const candidate of allowedAll) {
      if (primary.length >= 4) break;
      if (!primary.some((p) => p.view === candidate.view)) {
        primary.push(candidate);
      }
    }
  }
  primary = primary.slice(0, 4);

  const primaryViewSet = new Set(primary.map((p) => p.view));
  const secondaryModules = allowedAll.filter((item) => !primaryViewSet.has(item.view));
  const hiddenBadgeCount = secondaryModules.reduce((acc, m) => acc + (m.numericBadge || 0), 0);

  const moreItem: MobileNavItemDef = {
    id: 'more',
    label: 'Options',
    description: 'All modules & settings',
    view: '__more__',
    iconKey: 'more',
    group: 'account',
    badge: hiddenBadgeCount > 0 ? hiddenBadgeCount : undefined,
    numericBadge: hiddenBadgeCount,
    isMore: true,
  };

  return {
    roleDisplayName: getRoleDisplayName(user),
    primaryItems: [...primary, moreItem],
    secondaryModules,
    hiddenBadgeCount,
  };
}
