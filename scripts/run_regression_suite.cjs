const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

let testsPassed = 0;
let testsFailed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  [PASS] ${message}`);
    testsPassed++;
  } else {
    console.error(`  [FAIL] ${message}`);
    testsFailed++;
  }
}

console.log('==============================================================');
console.log('=== PRODUCTION AUDIT & REGRESSION TEST SUITE               ===');
console.log('==============================================================\n');

// ── TEST GROUP 1: Real TS RBAC & Routing Module Execution ─────────────────────
console.log('--- Test Group 1: Real Frontend RBAC & Routing Logic (via esbuild) ---');
try {
  // Compile actual src/lib/rbac.ts and src/lib/routing.ts to temporary CJS via bundled esbuild
  const esbuild = require('esbuild');
  const rbacBundle = esbuild.buildSync({
    entryPoints: [path.resolve('src/lib/rbac.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
  });
  const routingBundle = esbuild.buildSync({
    entryPoints: [path.resolve('src/lib/routing.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
  });

  const evalCjs = (code) => {
    const mod = { exports: {} };
    const fn = new Function('exports', 'require', 'module', code);
    fn(mod.exports, require, mod);
    return mod.exports;
  };

  const rbac = evalCjs(rbacBundle.outputFiles[0].text);
  const routing = evalCjs(routingBundle.outputFiles[0].text);

  assert(rbac.getRoleFlags({ role: 'INDUSTRY_GUEST' }).isIndustry === true, 'getRoleFlags recognizes INDUSTRY_GUEST as isIndustry');
  assert(rbac.getRoleFlags({ role: 'INDUSTRY' }).isIndustry === true, 'getRoleFlags recognizes INDUSTRY as isIndustry');
  assert(rbac.getRoleFlags({ role: 'STAFF' }).isFaculty === true, 'getRoleFlags recognizes STAFF as isFaculty');
  assert(rbac.getRoleFlags({ role: 'FACULTY' }).isFaculty === true, 'getRoleFlags recognizes FACULTY as isFaculty');
  assert(rbac.getRoleFlags({ role: 'STUDENT', is_coordinator: true }).isCoordinator === true, 'getRoleFlags recognizes student coordinator');

  assert(rbac.getDefaultViewForUser({ role: 'INDUSTRY' }) === 'industry-dashboard', 'INDUSTRY lands on industry-dashboard');
  assert(rbac.getDefaultViewForUser({ role: 'INDUSTRY_GUEST' }) === 'industry-dashboard', 'INDUSTRY_GUEST lands on industry-dashboard');
  assert(rbac.getDefaultViewForUser({ role: 'STUDENT' }) === 'dashboard', 'STUDENT lands on dashboard');

  const student = { id: '1', role: 'STUDENT', is_coordinator: false };
  const coord = { id: '2', role: 'STUDENT', is_coordinator: true };
  const advisor = { id: '3', role: 'CLASS_ADVISOR' };
  const faculty = { id: '4', role: 'FACULTY' };
  const staff = { id: '5', role: 'STAFF' };
  const hod = { id: '6', role: 'HOD' };
  const admin = { id: '7', role: 'SUPREME_ADMIN' };
  const indGuest = { id: '8', role: 'INDUSTRY_GUEST' };

  assert(!rbac.canAccessView(student, 'users'), 'STUDENT cannot access users');
  assert(!rbac.canAccessView(student, 'departments'), 'STUDENT cannot access departments');
  assert(!rbac.canAccessView(student, 'classes'), 'STUDENT cannot access classes');
  assert(!rbac.canAccessView(student, 'verifications'), 'STUDENT cannot access verifications');
  assert(!rbac.canAccessView(student, 'institutional-skill-heatmap'), 'STUDENT cannot access heatmap');
  assert(!rbac.canAccessView(student, 'industry-dashboard'), 'STUDENT cannot access industry-dashboard');
  assert(rbac.canAccessView(student, 'tasks'), 'STUDENT can access tasks');

  assert(rbac.canAccessView(coord, 'verifications'), 'COORDINATOR can access verifications');
  assert(rbac.canAccessView(coord, 'users'), 'COORDINATOR can access users');
  assert(!rbac.canAccessView(coord, 'institutional-skill-heatmap'), 'COORDINATOR cannot access institutional heatmap');
  assert(!rbac.canAccessView(coord, 'departments'), 'COORDINATOR cannot access departments');
  assert(!rbac.canAccessView(coord, 'industry-approvals'), 'COORDINATOR cannot access industry-approvals');

  assert(rbac.canAccessView(advisor, 'verifications') && rbac.canAccessView(advisor, 'institutional-skill-heatmap'), 'CLASS_ADVISOR can access verifications & heatmap');
  assert(!rbac.canAccessView(advisor, 'departments') && !rbac.canAccessView(advisor, 'industry-approvals'), 'CLASS_ADVISOR blocked from departments & industry approvals');

  assert(rbac.canAccessView(faculty, 'institutional-skill-heatmap') && rbac.canAccessView(staff, 'verifications'), 'FACULTY & STAFF can access heatmap & verifications');
  assert(!rbac.canAccessView(hod, 'departments') && rbac.canAccessView(hod, 'industry-approvals'), 'HOD can access industry-approvals but blocked from departments');
  assert(rbac.canAccessView(admin, 'departments') && rbac.canAccessView(admin, 'classes'), 'SUPREME_ADMIN can access departments & classes');

  assert(rbac.canAccessView(indGuest, 'industry-dashboard') && rbac.canAccessView(indGuest, 'industry-reports') && rbac.canAccessView(indGuest, 'users'), 'INDUSTRY_GUEST can access industry portal & candidate pool');
  assert(!rbac.canAccessView(indGuest, 'tasks') && !rbac.canAccessView(indGuest, 'verifications') && !rbac.canAccessView(indGuest, 'departments') && !rbac.canAccessView(indGuest, 'placement-readiness'), 'INDUSTRY_GUEST blocked from academic & admin views');
  assert(rbac.canAccessView(null, 'public-portfolio') && !rbac.canAccessView(null, 'dashboard'), 'Anonymous allowed public-portfolio only');

  assert(routing.parseRouteFromPath('/codingprogress/github').codingPlatformTab === 'GITHUB', 'parseRouteFromPath parses github tab');
  assert(routing.parseRouteFromPath('/verifications/pending').verificationFilter === 'PENDING', 'parseRouteFromPath parses verification filter');
  assert(routing.getPathFromState('industry-coding-assessments', 'LEETCODE', null) === '/industry/coding-assessments', 'getPathFromState maps industry route');
} catch (err) {
  console.error('  [ERROR] Group 1 failed to compile/execute real TS modules:', err);
  testsFailed++;
}

// ── TEST GROUP 2: Backend Security, RBAC & Logic Audits ─────────────────────
console.log('\n--- Test Group 2: Backend RBAC, SQLi & Ownership Security (server.ts) ---');
{
  const server = fs.readFileSync('server.ts', 'utf8');

  assert(server.includes("app.post('/api/upload/poster', authenticate, authorize("), 'POST /api/upload/poster requires authorize(...)');
  assert(server.includes("if (!(await canViewTask(req.user, t, taskClassIds)))"), 'GET /api/tasks/:id enforces canViewTask visibility');
  assert(server.includes("authorize(['SUPREME_ADMIN', 'HOD', 'CLASS_ADVISOR', 'FACULTY', 'STAFF', 'COORDINATOR'])") && server.includes("You do not have permission to view pending students"), 'GET /api/tasks/:id/pending-students enforces role & class/dept scope');
  assert(server.includes("You do not have permission to send reminders for this task"), 'POST /api/tasks/:id/send-pending-reminder enforces task ownership');

  assert(!server.includes("AND u.department_id='${department_id}'"), 'GET /api/admin/placement-funnel parameterized (no SQL injection)');
  assert(server.includes("const effectiveDeptId = reqUser.role === 'HOD' ? reqUser.department_id : (department_id || null);"), 'GET /api/admin/placement-funnel locks HOD to department');

  assert(server.includes("app.get('/api/analytics/institutional-skills-heatmap', authenticate, authorize("), 'Institutional skill heatmap enforces authorize(...)');
  assert(!server.includes("baselineCurriculumSkills"), 'Institutional skill heatmap has no fake baseline skill synthesis');
  assert(server.includes("else if (user.role === 'HOD' || isFacultyUser(user))") && !server.includes("studentsRes = await pool.query(`\n        SELECT u.id, u.full_name, u.register_number, u.email, u.department_id, u.class_id,\n               c.name as class_name, c.year, c.batch, d.name as department_name\n        FROM users u\n        LEFT JOIN classes c ON c.id = u.class_id\n        LEFT JOIN departments d ON d.id = u.department_id\n        WHERE u.role = 'STUDENT'\n      `)"), 'Institutional skill heatmap locks role scoping first and has no 0-row fallback');

  assert(server.includes("app.get('/api/team/report', authenticate, authorize("), 'GET /api/team/report enforces authorize(...)');
  assert(server.includes("Coordinators cannot review their own team submission"), 'POST /api/team/review blocks coordinator self-review');
  assert(server.includes("AND (t.leader_id = $") && server.includes("isRegStudent"), 'GET /api/team/submissions restricts regular students to own teams');

  assert(server.includes("This live room code is currently hosted by another user"), 'POST /api/teaching/rooms prevents active room hijacking');
  assert(server.includes("Posting belongs to another company") && server.includes("Application belongs to another company") && server.includes("Assessment belongs to another company"), 'Industry routes enforce company_id ownership isolation');
  assert(server.includes("u.role IN ('INDUSTRY', 'INDUSTRY_GUEST')"), 'Admin industry approval lists include INDUSTRY_GUEST');

  // Connection release check
  const lines = server.split(/\r?\n/);
  let connectCount = 0;
  let hasLeak = false;
  lines.forEach((l, i) => {
    if (l.includes('const client = await pool.connect();')) {
      connectCount++;
      const block = lines.slice(i, i + 300).join('\n');
      if (!block.includes('client.release()')) {
        hasLeak = true;
      }
    }
  });
  assert(connectCount > 0 && !hasLeak, `All ${connectCount} pool.connect() usages release client safely`);
}

// ── TEST GROUP 3: Frontend Workflow, Crash & Leak Guards ────────────────────
console.log('\n--- Test Group 3: Frontend Workflow, Notice Parity & Leak Prevention ---');
{
  const verifications = fs.readFileSync('src/modules/verifications/VerificationsView.tsx', 'utf8');
  assert(/import[\s\S]*\bHistory\b[\s\S]*from 'lucide-react'/.test(verifications), 'VerificationsView imports History icon from lucide-react');
  assert(!/\balert\s*\(/.test(verifications), 'VerificationsView does not use blocking window.alert()');

  const submissions = fs.readFileSync('src/modules/submissions/SubmissionsView.tsx', 'utf8');
  assert(submissions.includes('String(sub.user_id) !== String(user?.id)'), 'SubmissionsView blocks coordinator self-verification');
  assert(submissions.includes('onOpenRejectionModal'), 'SubmissionsView routes Reject button through rejection reason modal');

  const useAppData = fs.readFileSync('src/hooks/useAppData.ts', 'utf8');
  assert(useAppData.includes('/api/notices/upload') && useAppData.includes('description: noticeForm.content.trim()') && useAppData.includes('class_ids'), 'useAppData handleCreateNotice uploads attachment and posts aligned JSON schema');
  assert(useAppData.includes('/api/team/submissions') && useAppData.includes('fetchTeamSubmissions'), 'useAppData fetches teamSubmissions');
  assert(useAppData.includes("'app_cache_users'") && useAppData.includes("setTeamSubmissions([])") && useAppData.includes("setHodStats(null)"), 'useAppData handleLogout clears sessionStorage caches & role states');
  assert(!/setTasks\([\s\S]{0,120}addToast\(`Task status updated/.test(useAppData), 'toggleTaskStatus does not toast success before API response');

  const globalModals = fs.readFileSync('src/components/modals/GlobalModals.tsx', 'utf8');
  assert(globalModals.includes('class_ids: app.noticeForm.class_ids'), 'GlobalModals CreateNoticeModal preserves class_ids multi-select');

  const viewRouter = fs.readFileSync('src/modules/ViewRouter.tsx', 'utf8');
  assert(viewRouter.includes('canAccessView(app.user, app.view)'), 'ViewRouter enforces canAccessView RBAC guard');
  assert(!/setTimeout\(\(\)\s*=>\s*app\.setFooterModal/.test(viewRouter), 'ViewRouter does not schedule setTimeout inside render');

  const tasksView = fs.readFileSync('src/modules/tasks/TasksView.tsx', 'utf8');
  const teamModal = fs.readFileSync('src/components/modals/TeamModal.tsx', 'utf8');
  assert(!/URL\.createObjectURL\(/.test(tasksView) && tasksView.includes('<DraftProofPreview'), 'TasksView uses memoized DraftProofPreview instead of inline URL.createObjectURL');
  assert(!/URL\.createObjectURL\(/.test(teamModal) && teamModal.includes('useObjectUrl(teamProofFile)'), 'TeamModal uses useObjectUrl hook with cleanup');
  assert(!/Number\((taskId|userId|task\.id)\)/.test(tasksView), 'TasksView has zero Number(uuid) casts');
}

// ── TEST GROUP 4: Mobile Viewport & Responsive UI Integrity ─────────────────
console.log('\n--- Test Group 4: Mobile Viewport & Responsive UI Invariants ---');
{
  const appTsx = fs.readFileSync('src/App.tsx', 'utf8');
  assert(appTsx.includes('<MobileBottomNav') && appTsx.includes('getDefaultViewForUser'), 'App.tsx mounts MobileBottomNav and role-based post-login route');
  assert(!appTsx.includes('h-screen w-screen') && appTsx.includes('h-[100dvh] w-full') && appTsx.includes('pb-20 lg:pb-0'), 'App.tsx uses responsive 100dvh full width and bottom nav clearance');

  const mobileNav = fs.readFileSync('src/components/layout/MobileBottomNav.tsx', 'utf8');
  assert(mobileNav.includes('env(safe-area-inset-bottom)'), 'MobileBottomNav includes iOS safe-area-inset-bottom padding');
  assert(!mobileNav.split('if (isCoordinator)')[1].split('if (isAdvisor)')[0].includes('institutional-skill-heatmap'), 'MobileBottomNav removes heatmap from Coordinator menu');

  const studentHistory = fs.readFileSync('src/components/modals/StudentHistoryModal.tsx', 'utf8');
  const defaulterEmail = fs.readFileSync('src/components/modals/TaskDefaulterEmailModal.tsx', 'utf8');
  assert(!studentHistory.includes('subtitle=') && studentHistory.includes('description=') && studentHistory.includes('maxWidth="2xl"'), 'StudentHistoryModal passes valid FloatingModal props');
  assert(!defaulterEmail.includes('subtitle=') && defaulterEmail.includes('description=') && defaulterEmail.includes('maxWidth="2xl"'), 'TaskDefaulterEmailModal passes valid FloatingModal props');
  assert(studentHistory.includes('overflow-x-auto'), 'StudentHistoryModal table wraps inside overflow-x-auto');

  for (const uiFile of ['src/components/ui/Input.tsx', 'src/components/ui/Select.tsx', 'src/components/ui/Textarea.tsx']) {
    const code = fs.readFileSync(uiFile, 'utf8');
    assert(code.includes('text-base md:text-sm'), `${uiFile} uses text-base md:text-sm to prevent mobile auto-zoom`);
  }

  const inspector = fs.readFileSync('src/components/modals/SubmissionInspectorModal.tsx', 'utf8');
  assert(inspector.includes('overflow-y-auto lg:overflow-hidden') && inspector.includes('h-[92dvh]'), 'SubmissionInspectorModal scrolls vertically on small mobile viewports');
}

// ── TEST GROUP 5: Dashboard Gender, Event & Status Filter Consistency ─────────
console.log('\n--- Test Group 5: Dashboard UnifiedAnalyzer Filtering (via esbuild) ---');
try {
  const esbuild = require('esbuild');
  const analyzerBundle = esbuild.buildSync({
    entryPoints: [path.resolve('src/modules/dashboard/analyzerUtils.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
  });

  const mod = { exports: {} };
  const fn = new Function('exports', 'require', 'module', analyzerBundle.outputFiles[0].text);
  fn(mod.exports, require, mod);
  const { computeAnalyzerData, getStudentGender } = mod.exports;

  // Build synthetic cohort matching real scenario: 30 boys + 20 girls in Class A, plus 5 boys in Class B
  const users = [];
  for (let i = 1; i <= 30; i++) {
    users.push({ id: `b-${i}`, role: 'STUDENT', full_name: `Boy ${i}`, gender: i % 2 === 0 ? 'MALE' : 'M', class_id: 'cls-a', department_id: 'dept-1' });
  }
  for (let i = 1; i <= 20; i++) {
    users.push({ id: `g-${i}`, role: 'STUDENT', full_name: `Girl ${i}`, gender: i === 1 ? 'F' : i === 2 ? 'Girl' : 'FEMALE', class_id: 'cls-a', department_id: 'dept-1' });
  }
  users.push({ id: 'b-clsb-1', role: 'STUDENT', full_name: 'Other Class Boy', gender: 'MALE', class_id: 'cls-b', department_id: 'dept-1' });

  const classes = [
    { id: 'cls-a', name: 'III IT A', department_id: 'dept-1', year: 3 },
    { id: 'cls-b', name: 'II IT B', department_id: 'dept-1', year: 2 },
  ];
  const tasks = [
    { id: 'tcs-vita', title: 'TCS Code Vita', department_id: 'dept-1', class_ids: ['cls-a'] },
    { id: 'sih-hack', title: 'SIH Hackathon', department_id: 'dept-1', class_ids: ['cls-a', 'cls-b'] },
  ];
  const submissions = [];
  // 13 boys completed/verified TCS Code Vita; 1 boy skipped
  for (let i = 1; i <= 10; i++) submissions.push({ id: `sbv-${i}`, user_id: `b-${i}`, task_id: 'tcs-vita', status: 'VERIFIED' });
  for (let i = 11; i <= 13; i++) submissions.push({ id: `sbs-${i}`, user_id: `b-${i}`, task_id: 'tcs-vita', status: 'SUBMITTED' });
  submissions.push({ id: 'sb-skip-1', user_id: 'b-14', task_id: 'tcs-vita', status: 'NOT_PARTICIPATING' });
  // 5 girls completed TCS Code Vita; 1 girl skipped
  for (let i = 1; i <= 5; i++) submissions.push({ id: `sgv-${i}`, user_id: `g-${i}`, task_id: 'tcs-vita', status: 'VERIFIED' });
  submissions.push({ id: 'sg-skip-1', user_id: 'g-6', task_id: 'tcs-vita', status: 'NOT_PARTICIPATING' });
  // Different event (SIH Hackathon): 2 boys verified + 3 girls submitted
  for (let i = 1; i <= 2; i++) submissions.push({ id: `sb-sih-${i}`, user_id: `b-${i}`, task_id: 'sih-hack', status: 'VERIFIED' });
  for (let i = 1; i <= 3; i++) submissions.push({ id: `sg-sih-${i}`, user_id: `g-${i}`, task_id: 'sih-hack', status: 'SUBMITTED' });

  assert(getStudentGender({ gender: 'F' }) === 'FEMALE' && getStudentGender({ gender: 'Girl' }) === 'FEMALE', 'Normalizes F and Girl variants as FEMALE');

  // Case 1: Event = TCS Code Vita, Gender = BOYS, Status = ALL
  const case1 = computeAnalyzerData({
    role: 'CLASS_ADVISOR', users, tasks, submissions, classes,
    userDepartmentId: 'dept-1', userClassId: 'cls-a',
    analyzerTaskFilter: 'tcs-vita', analyzerGenderFilter: 'BOYS', analyzerStatusFilter: 'ALL',
  });
  assert(
    case1.cardStats.total === 30 && case1.cardStats.boysTotal === 30 && case1.cardStats.girlsTotal === 0,
    'Case 1 Total Students shows only boys (30) with girls = 0'
  );
  assert(
    case1.cardStats.responded === 13 && case1.cardStats.boysResponded === 13 && case1.cardStats.girlsResponded === 0,
    'Case 1 Responded shows only boys (13) with girls = 0'
  );
  assert(
    case1.cardStats.completed === 13 && case1.cardStats.boysCompleted === 13 && case1.cardStats.girlsCompleted === 0,
    'Case 1 Completed shows only boys (13) with girls = 0'
  );
  assert(
    case1.cardStats.skipped === 1 && case1.cardStats.boysSkipped === 1 && case1.cardStats.girlsSkipped === 0,
    'Case 1 Skipped shows only boys (1) with girls = 0'
  );

  // Case 2: Event = TCS Code Vita, Gender = GIRLS, Status = ALL
  const case2 = computeAnalyzerData({
    role: 'CLASS_ADVISOR', users, tasks, submissions, classes,
    userDepartmentId: 'dept-1', userClassId: 'cls-a',
    analyzerTaskFilter: 'tcs-vita', analyzerGenderFilter: 'GIRLS', analyzerStatusFilter: 'ALL',
  });
  assert(
    case2.cardStats.total === 20 && case2.cardStats.boysTotal === 0 && case2.cardStats.girlsTotal === 20 &&
    case2.cardStats.responded === 5 && case2.cardStats.boysResponded === 0 && case2.cardStats.girlsResponded === 5 &&
    case2.cardStats.completed === 5 && case2.cardStats.boysCompleted === 0 && case2.cardStats.girlsCompleted === 5 &&
    case2.cardStats.skipped === 1 && case2.cardStats.boysSkipped === 0 && case2.cardStats.girlsSkipped === 1,
    'Case 2 Gender = GIRLS isolates all 4 cards and zeroed Boys counts accurately'
  );

  // Case 3: Event = TCS Code Vita, Gender = ALL, Status = ALL
  const case3 = computeAnalyzerData({
    role: 'CLASS_ADVISOR', users, tasks, submissions, classes,
    userDepartmentId: 'dept-1', userClassId: 'cls-a',
    analyzerTaskFilter: 'tcs-vita', analyzerGenderFilter: 'ALL', analyzerStatusFilter: 'ALL',
  });
  assert(
    case3.cardStats.total === 50 && case3.cardStats.boysTotal === 30 && case3.cardStats.girlsTotal === 20 &&
    case3.cardStats.responded === 18 && case3.cardStats.boysResponded === 13 && case3.cardStats.girlsResponded === 5 &&
    case3.cardStats.completed === 18 && case3.cardStats.boysCompleted === 13 && case3.cardStats.girlsCompleted === 5 &&
    case3.cardStats.skipped === 2 && case3.cardStats.boysSkipped === 1 && case3.cardStats.girlsSkipped === 1,
    'Case 3 Gender = ALL sums boys + girls consistently across all 4 cards'
  );

  // Case 4/5: Event changes + HOD scope excludes unassigned class when event is class-specific
  const hodTcs = computeAnalyzerData({
    role: 'HOD', users, tasks, submissions, classes,
    userDepartmentId: 'dept-1', analyzerTaskFilter: 'tcs-vita',
    analyzerGenderFilter: 'BOYS', analyzerStatusFilter: 'ALL',
  });
  const hodSih = computeAnalyzerData({
    role: 'HOD', users, tasks, submissions, classes,
    userDepartmentId: 'dept-1', analyzerTaskFilter: 'sih-hack',
    analyzerGenderFilter: 'BOYS', analyzerStatusFilter: 'ALL',
  });
  assert(
    hodTcs.cardStats.total === 30 && hodTcs.cardStats.completed === 13 &&
    hodSih.cardStats.total === 31 && hodSih.cardStats.completed === 2 && hodSih.cardStats.skipped === 0,
    'Case 5 Switching Event updates eligible student scope & all card metrics immediately'
  );

  // Case 6: Status filter preserves overview card metrics while filtering table rows accurately inside gender cohort
  const pendingBoys = computeAnalyzerData({
    role: 'CLASS_ADVISOR', users, tasks, submissions, classes,
    userDepartmentId: 'dept-1', userClassId: 'cls-a',
    analyzerTaskFilter: 'tcs-vita', analyzerGenderFilter: 'BOYS', analyzerStatusFilter: 'PENDING',
  });
  const skippedGirls = computeAnalyzerData({
    role: 'CLASS_ADVISOR', users, tasks, submissions, classes,
    userDepartmentId: 'dept-1', userClassId: 'cls-a',
    analyzerTaskFilter: 'tcs-vita', analyzerGenderFilter: 'GIRLS', analyzerStatusFilter: 'NOT_PARTICIPATING',
  });
  assert(
    pendingBoys.cardStats.completed === 13 && pendingBoys.filteredRows.length === 16 &&
    pendingBoys.filteredRows.every(r => r.normalizedGender === 'MALE') &&
    skippedGirls.filteredRows.length === 1 && skippedGirls.filteredRows[0].id === 'g-6',
    'Case 6 Status filter filters rows within active gender cohort without breaking overview cards'
  );
} catch (err) {
  console.error('  [ERROR] Group 5 failed:', err);
  testsFailed++;
}

// ============================================================================
// TEST GROUP 6: PERFORMANCE & LOADING OPTIMIZATION REGRESSION GATES
// ============================================================================
console.log('\n--- TEST GROUP 6: Performance & Query Optimization Gates ---');
try {
  const serverSource = fs.readFileSync(path.join(__dirname, '..', 'server.ts'), 'utf8');
  const vercelCfg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'vercel.json'), 'utf8'));
  const dbSource = fs.readFileSync(path.join(__dirname, '..', 'db.ts'), 'utf8');
  const useAppDataSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'hooks', 'useAppData.ts'), 'utf8');
  const codingViewSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'modules', 'coding', 'CodingProgressView.tsx'), 'utf8');

  assert(
    Array.isArray(vercelCfg.regions) && vercelCfg.regions.includes('sin1') && !vercelCfg.regions.includes('bom1'),
    'vercel.json colocates compute in sin1 (Singapore) alongside ap-southeast-1 Supabase'
  );

  // db.ts fast path skips sequential DDL roundtrips when schema already verified
  const fastPathMatch = dbSource.match(/if\s*\(count\s*>=\s*5\)\s*\{([\s\S]*?)hasVerifiedDBSchema\s*=\s*true;\s*return;\s*\}/);
  assert(
    Boolean(fastPathMatch) && !/fastMigrations/.test(fastPathMatch[1]),
    'db.ts initDB fast path skips sequential DDL fastMigrations on cold starts'
  );

  // server.ts single-query authenticate join + INDUSTRY_GUEST approval enforcement
  const authSlice = serverSource.slice(
    serverSource.indexOf('const authCached = userAuthCache.get'),
    serverSource.indexOf('req.user = {')
  );
  assert(
    /LEFT JOIN company_profiles cp ON cp\.user_id = u\.id/.test(authSlice) &&
    /user\.role === 'INDUSTRY' \|\| user\.role === 'INDUSTRY_GUEST'/.test(authSlice) &&
    /!user\.company_is_verified/.test(authSlice),
    'server.ts authenticate merges company_profiles verification into single cached query and enforces INDUSTRY_GUEST'
  );

  // server.ts /api/bootstrap includes notices & myClass via shared getNoticesForUser helper
  assert(
    /async function getNoticesForUser/.test(serverSource) &&
    /app\.get\('\/api\/bootstrap'[\s\S]*getNoticesForUser\(dbUser\)[\s\S]*notices:\s*notices\s*\|\|\s*\[\][\s\S]*myClass/.test(serverSource),
    'server.ts /api/bootstrap hydrates notices and myClass via shared cached helper'
  );

  // server.ts coding endpoints share 30s batch caches and /api/github/stats avoids extra weeklyAgg query
  const lcDailySlice = serverSource.slice(
    serverSource.indexOf("app.get('/api/leetcode/progress/daily'"),
    serverSource.indexOf("app.get('/api/leetcode/progress/weekly'")
  );
  const ghStatsSlice = serverSource.slice(
    serverSource.indexOf("app.get('/api/github/stats'"),
    serverSource.indexOf("app.post(['/api/github/sync/my'")
  );
  assert(
    /async function getEnrichedLeetcodeCached/.test(serverSource) &&
    /async function getEnrichedGithubCached/.test(serverSource) &&
    /getEnrichedLeetcodeCached\(scope,\s*dateStr\)/.test(lcDailySlice) &&
    /getApiCache\(cacheKey\)/.test(ghStatsSlice) &&
    /getEnrichedGithubCached\(scope,\s*dateStr\)/.test(ghStatsSlice) &&
    !/weeklyAgg/.test(ghStatsSlice),
    'server.ts LeetCode and GitHub endpoints share cached batch helpers without redundant weeklyAgg SQL query'
  );

  // server.ts /api/assessment/my-results uses cached active bank lookup instead of per-row Promise.all(enrichAssessmentRow)
  const myResultsSlice = serverSource.slice(
    serverSource.indexOf("app.get('/api/assessment/my-results'"),
    serverSource.indexOf("app.get('/api/assessment/remedial-plan'")
  );
  assert(
    /assessment_questions_active_all/.test(myResultsSlice) && !/enrichAssessmentRow/.test(myResultsSlice),
    'server.ts /api/assessment/my-results reconstructs summaries in batch instead of N+1 Promise.all'
  );

  // server.ts /api/placement/readiness-dashboard fetches scoped students first and filters metrics via ANY($1)
  const readinessSlice = serverSource.slice(
    serverSource.indexOf("app.get('/api/placement/readiness-dashboard'"),
    serverSource.indexOf("app.get('/api/placement/my-readiness'")
  );
  assert(
    /if\s*\(studentsRes\.rows\.length\s*===\s*0\)/.test(readinessSlice) &&
    /FROM student_assessments[\s\S]{0,120}WHERE user_id = ANY\(\$1(?:::uuid\[\])?\)/.test(readinessSlice) &&
    /FROM task_submissions[\s\S]{0,120}WHERE user_id = ANY\(\$1(?:::uuid\[\])?\)/.test(readinessSlice),
    'server.ts /api/placement/readiness-dashboard scopes all 6 metric queries to filtered studentIds'
  );

  // server.ts /api/industry/postings/:id/ranking batches skills & metrics without N+1 loop
  const rankingSlice = serverSource.slice(
    serverSource.indexOf("app.get('/api/industry/postings/:id/ranking'"),
    serverSource.indexOf("app.post('/api/postings/:id/apply'")
  );
  assert(
    /industry_posting_ranking_/.test(rankingSlice) &&
    !/Promise\.all\(studentsRes\.rows\.map/.test(rankingSlice) &&
    /WHERE user_id = ANY\(\$1::uuid\[\]\)/.test(rankingSlice),
    'server.ts /api/industry/postings/:id/ranking eliminates N+1 student queries via bulk ANY($1) lookups + cache'
  );

  // Frontend useAppData.ts hydrates stats/notices/notifications/myClass from bootstrap without duplicate mount calls
  const bootstrapEffect = useAppDataSource.slice(
    useAppDataSource.indexOf('// Bootstrap trigger on mount'),
    useAppDataSource.indexOf('// Logout handler')
  );
  assert(
    /setSupremeStats\(bData\.stats\)/.test(useAppDataSource) &&
    /setHodStats\(bData\.stats\)/.test(useAppDataSource) &&
    /setNotices\(bData\.notices\)/.test(useAppDataSource) &&
    !/fetchNotices\(\)/.test(bootstrapEffect) &&
    !/fetchNotifications\(\)/.test(bootstrapEffect),
    'src/hooks/useAppData.ts consumes bootstrap payload directly without duplicate startup fetches'
  );

  // Frontend CodingProgressView.tsx exposes loading indicators & avoids client-filter refetch storm
  const codingEffectMatch = codingViewSource.match(/if\s*\(!token\s*\|\|\s*!user\?\.role\)\s*return;[\s\S]*?\},\s*\[(.*?)\]\);/);
  assert(
    Boolean(codingEffectMatch) &&
    !/selectedLeetcodeYear|selectedLeetcodeClassId/.test(codingEffectMatch[1]) &&
    /codingPlatformTab === 'GITHUB'[\s\S]{0,80}fetchGithubProgress/.test(codingEffectMatch[0]) &&
    /loadingLeetcode && sortedLeetcodeProgressList\.length === 0/.test(codingViewSource) &&
    /loadingGithub && sortedGithubProgressList\.length === 0/.test(codingViewSource),
    'src/modules/coding/CodingProgressView.tsx avoids client-filter refetches, lazy-loads GitHub tab, and shows loading rows'
  );

  // Team creation & classmate selection regression gates
  const globalModalsSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'components', 'modals', 'GlobalModals.tsx'), 'utf8');
  const teamModalSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'components', 'modals', 'TeamModal.tsx'), 'utf8');
  const classmatesRouteSlice = serverSource.slice(
    serverSource.indexOf("app.get('/api/team/classmates/:taskId'"),
    serverSource.indexOf("app.post('/api/team/create'")
  );
  assert(
    /eligibleClassmates=\{app\.eligibleClassmates \|\| \[\]\}/.test(globalModalsSource) &&
    /isSubmittingTeam=\{Boolean\(app\.isSubmittingTeam\)\}/.test(globalModalsSource) &&
    /isLoadingClassmates=\{Boolean\(app\.isLoadingClassmates\)\}/.test(globalModalsSource),
    'GlobalModals passes eligibleClassmates, isLoadingClassmates, and isSubmittingTeam props to TeamModal'
  );
  assert(
    /availableClassmates/.test(teamModalSource) &&
    /isLoadingClassmates && availableClassmates\.length === 0/.test(teamModalSource) &&
    /classmatesList \|\| \[\]/.test(teamModalSource),
    'TeamModal supports both eligibleClassmates and classmatesList and renders loading state'
  );
  const openTeamSlice = useAppDataSource.slice(
    useAppDataSource.indexOf('const openTeamModal = useCallback'),
    useAppDataSource.indexOf('const handleCreateSoloTeam = useCallback')
  );
  assert(
    !/!\s*data\.team\s*&&\s*user\?\.role === 'STUDENT'/.test(openTeamSlice) &&
    !/!\s*newTeamName\.trim\(\)\s*\|\|\s*selectedClassmateIds\.length === 0/.test(openTeamSlice),
    'useAppData openTeamModal fetches classmates for leader invites too and handleCreateTeam supports optional initial invites'
  );
  assert(
    !/\bNOT IN\b/i.test(classmatesRouteSlice) && /NOT EXISTS/i.test(classmatesRouteSlice),
    'server.ts GET /api/team/classmates/:taskId uses NULL-safe NOT EXISTS instead of NOT IN'
  );
} catch (err) {
  console.error('  [ERROR] Group 6 failed:', err);
  testsFailed++;
}

// ── TEST GROUP 7: MODULE FUNCTIONAL PARITY & BUG-FIX GATES ──────────────────
console.log('\n--- Test Group 7: Module Functional Parity & Hidden Bug-Fix Gates ---');
try {
  const g7ServerSource = fs.readFileSync(path.join(__dirname, '..', 'server.ts'), 'utf8');
  const appSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'App.tsx'), 'utf8');
  const portfolioSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'modules', 'portfolio', 'PublicStudentPortfolioView.tsx'), 'utf8');
  const globalModalsSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'components', 'modals', 'GlobalModals.tsx'), 'utf8');
  const notificationsDrawerSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'components', 'modals', 'NotificationsDrawer.tsx'), 'utf8');
  const viewRouterSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'modules', 'ViewRouter.tsx'), 'utf8');
  const verificationsSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'modules', 'verifications', 'VerificationsView.tsx'), 'utf8');
  const codingViewSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'modules', 'coding', 'CodingProgressView.tsx'), 'utf8');
  const classesViewSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'modules', 'admin', 'ClassesView.tsx'), 'utf8');
  const industryApprovalsSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'modules', 'admin', 'IndustryApprovalsView.tsx'), 'utf8');
  const usersViewSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'modules', 'admin', 'UsersView.tsx'), 'utf8');
  const profileViewSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'modules', 'profile', 'StudentProfileView.tsx'), 'utf8');
  const industryPortalSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'modules', 'industry', 'IndustryPortalView.tsx'), 'utf8');
  const studentOppSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'modules', 'opportunities', 'StudentOpportunitiesView.tsx'), 'utf8');

  // 1. PublicStudentPortfolioView prop contract
  assert(
    /regNo=\{app\.publicPortfolioRegNo\}/.test(appSource) &&
    /onBackToApp=\{\(\) => app\.setView\('dashboard'\)\}/.test(appSource) &&
    /regNo \|\| registerNumber/.test(portfolioSource),
    'App.tsx and PublicStudentPortfolioView match regNo/onBackToApp props with fallback'
  );

  // 2. GlobalModals passes inspector profile & export role scope props
  assert(
    /onViewStudentProfile=\{\(studentId\) => app\.setViewingStaffStudentProfile\(studentId\)\}/.test(globalModalsSource) &&
    /isCoordinator=\{app\.isCoordinator\}/.test(globalModalsSource) &&
    /hodStats=\{app\.hodStats\}/.test(globalModalsSource) &&
    /myClass=\{app\.myClass\}/.test(globalModalsSource),
    'GlobalModals passes onViewStudentProfile to SubmissionInspectorModal and role scope props to ExportModal'
  );

  // 3. NotificationsDrawer does not fall back to unrelated invitations
  assert(
    !/\|\| myInvitations\[0\]/.test(notificationsDrawerSource) &&
    /isTeamInv && matchingInv/.test(notificationsDrawerSource),
    'NotificationsDrawer strictly binds Accept/Decline actions to matched team invitations'
  );

  // 4. VerificationsView Review History modal wired end-to-end
  assert(
    /reviewsModalSub/.test(verificationsSource) &&
    /reviewHistoryList/.test(verificationsSource) &&
    /FloatingModal/.test(verificationsSource) &&
    /Verification Review History/.test(verificationsSource),
    'VerificationsView fetches and renders Review History FloatingModal'
  );

  // 5. ViewRouter syncs CodingProgress platform tabs & IndustryApprovals refresh
  assert(
    /codingPlatformTab=\{app\.codingPlatformTab\}/.test(viewRouterSource) &&
    /onPlatformTabChange=\{app\.setCodingPlatformTab\}/.test(viewRouterSource) &&
    /onPlatformTabChange\?\.\(tab\)/.test(codingViewSource) &&
    /onRefresh=\{\(\) => app\.fetchIndustryData\(\)\}/.test(viewRouterSource) &&
    /onRefresh\?\.\(\)/.test(industryApprovalsSource),
    'ViewRouter syncs CodingProgress platform tabs and refreshes app industry state on approval'
  );

  // 6. ClassesView advisor sync & backend class update/delete cache invalidation
  const postClassesSlice = g7ServerSource.slice(
    g7ServerSource.indexOf("app.post('/api/classes'"),
    g7ServerSource.indexOf("app.delete('/api/classes/:id'")
  );
  const deleteClassesSlice = g7ServerSource.slice(
    g7ServerSource.indexOf("app.delete('/api/classes/:id'"),
    g7ServerSource.indexOf("app.get('/api/users'")
  );
  assert(
    /effectiveName/.test(classesViewSource) &&
    /Class details updated successfully/.test(classesViewSource) &&
    /advisor_id = \$1/.test(postClassesSlice) &&
    /invalidateApiCache\('my_class_'\)/.test(postClassesSlice) &&
    /invalidateApiCache\('my_class_'\)/.test(deleteClassesSlice),
    'ClassesView & /api/classes handle advisor updates, missing class_id fallback, and cache invalidation'
  );

  // 7. Industry revoke resets is_verified=FALSE
  const industryApproveSlice = g7ServerSource.slice(
    g7ServerSource.indexOf("app.post('/api/admin/industry/approve/:userId'"),
    g7ServerSource.indexOf("app.post('/api/industry/postings'")
  );
  assert(
    /is_verified=FALSE,\s*verified_by=NULL,\s*verified_at=NULL/.test(industryApproveSlice),
    'POST /api/admin/industry/approve/:userId resets is_verified=FALSE on revoke/reject'
  );

  // 8. Pending student approvals, bootstrap status fields, HOD dept guard & UsersView filters
  const approveStudentSlice = g7ServerSource.slice(
    g7ServerSource.indexOf("app.post('/api/advisor/pending-students/:id/approve'"),
    g7ServerSource.indexOf("app.post('/api/advisor/pending-students/:id/reject'")
  );
  const rejectStudentSlice = g7ServerSource.slice(
    g7ServerSource.indexOf("app.post('/api/advisor/pending-students/:id/reject'"),
    g7ServerSource.indexOf("app.get('/api/auth/me'")
  );
  const bootstrapUsersSlice = g7ServerSource.slice(
    g7ServerSource.indexOf('const fetchUsers = async'),
    g7ServerSource.indexOf("getCachedOrQuery('departments_all'")
  );
  assert(
    /invalidateUserAuthCache\(id\)/.test(approveStudentSlice) &&
    /req\.user\.role === 'HOD'/.test(rejectStudentSlice) &&
    /invalidateUserAuthCache\(id\)/.test(rejectStudentSlice) &&
    /u\.status,\s*u\.is_approved,\s*u\.is_active/.test(bootstrapUsersSlice) &&
    /u\.is_approved === false && u\.status !== 'REJECTED'/.test(usersViewSource) &&
    /Failed to update coordinator status/.test(usersViewSource) &&
    /Network error deleting user/.test(usersViewSource),
    'Bootstrap includes approval status columns; advisor reject guards HOD dept & UsersView excludes REJECTED from pending'
  );

  // 9. StudentProfileView checks res.ok on deletes and reports add/save errors
  assert(
    /Network error removing project/.test(profileViewSource) &&
    /Network error removing internship/.test(profileViewSource) &&
    /Network error removing certification/.test(profileViewSource) &&
    /Network error removing achievement/.test(profileViewSource) &&
    !/catch \{\s*\}/.test(profileViewSource),
    'StudentProfileView checks res.ok before delete toasts and eliminates silent catch blocks'
  );

  // 10. IndustryPortalView & StudentOpportunitiesView handle loading and network errors safely
  assert(
    /finally\s*\{\s*setLoading\(false\)/.test(industryPortalSource) &&
    /Network error creating posting/.test(industryPortalSource) &&
    /Network error updating application status/.test(industryPortalSource) &&
    /Network error saving profile/.test(industryPortalSource) &&
    /finally\s*\{\s*setMatchLoading\(false\)/.test(studentOppSource),
    'IndustryPortalView and StudentOpportunitiesView wrap async actions in try/catch/finally'
  );
} catch (err) {
  console.error('  [ERROR] Group 7 failed:', err);
  testsFailed++;
}

// ── TEST GROUP 8: TASK DESCRIPTION FORMATTING & SERVERLESS EMAIL DELIVERY ──
console.log('\n--- Test Group 8: Bold/Italic Formatting & Serverless Email Delivery Gates ---');
try {
  const esbuild = require('esbuild');
  const React = require('react');
  const ReactDOMServer = require('react-dom/server');

  const ftdBundle = esbuild.buildSync({
    entryPoints: [path.resolve('src/components/common/FormattedTaskDescription.tsx')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    external: ['react', 'react-dom'],
    write: false,
  });

  const mod = { exports: {} };
  const fn = new Function('exports', 'require', 'module', ftdBundle.outputFiles[0].text);
  fn(mod.exports, require, mod);
  const { FormattedTaskDescription } = mod.exports;
  const renderHtml = (content) =>
    ReactDOMServer.renderToStaticMarkup(React.createElement(FormattedTaskDescription, { content }));

  // 1. Bold, italic, bold+italic, nested, HTML tags, URL underscores, and multi-line blocks
  const boldHtml = renderHtml('**Bold Heading**');
  assert(boldHtml.includes('<strong') && boldHtml.includes('Bold Heading</strong>'), 'Renders **bold** as <strong>');

  const italicHtml = renderHtml('*Italic Note*');
  assert(italicHtml.includes('<em') && italicHtml.includes('Italic Note</em>'), 'Renders *italic* as <em>');

  const boldItalicHtml = renderHtml('***Bold And Italic***');
  assert(
    boldItalicHtml.includes('<strong') && boldItalicHtml.includes('<em') && boldItalicHtml.includes('Bold And Italic</em></strong>'),
    'Renders ***bold italic*** as nested <strong><em>'
  );

  const nestedHtml = renderHtml('**Bold with *nested italic* inside**');
  assert(
    nestedHtml.includes('<strong') && nestedHtml.includes('Bold with ') && nestedHtml.includes('nested italic</em>'),
    'Renders nested *italic* inside **bold** cleanly'
  );

  const htmlTagNested = renderHtml('<b><i>HTML Bold Italic</i></b>');
  assert(
    htmlTagNested.includes('<strong') && htmlTagNested.includes('<em') && htmlTagNested.includes('HTML Bold Italic</em>'),
    'Recursively parses nested <b><i> tags'
  );

  const multilineRealWorld = renderHtml(
    '**About the Contest\nThermax flagship programme.\n\nBuilding on success.\n**\nhttps://www.naukri.com/campus/apps?utm_campaign=naukri_campus_promo&utm_medium=email'
  );
  assert(
    !multilineRealWorld.includes('**') &&
    multilineRealWorld.includes('About the Contest</strong>') &&
    multilineRealWorld.includes('Thermax flagship programme.</strong>') &&
    multilineRealWorld.includes('Building on success.</strong>') &&
    multilineRealWorld.includes('<a ') &&
    multilineRealWorld.includes('utm_campaign=naukri_campus_promo'),
    'Normalizes multi-line **...** blocks across paragraphs and preserves URL underscores'
  );

  const editorSrc = fs.readFileSync(path.resolve('src/components/common/TaskDescriptionEditor.tsx'), 'utf8');
  assert(
    editorSrc.includes('getEmphasisState') && editorSrc.includes('wrapEmphasis') && editorSrc.includes('surroundingLen'),
    'TaskDescriptionEditor supports Bold+Italic toggle state machine and surrounding marker detection'
  );

  const tasksViewSrc = fs.readFileSync(path.resolve('src/modules/tasks/TasksView.tsx'), 'utf8');
  assert(
    tasksViewSrc.includes('deadline: deadlineIso') && tasksViewSrc.includes('validateNewTask') && tasksViewSrc.includes('posterPreview &&'),
    'TasksView converts deadline to ISO UTC, validates required fields, and renders poster in Live Preview'
  );
  assert(
    tasksViewSrc.includes('getSubmissionScopeLabel') &&
    tasksViewSrc.includes('target_student_count') &&
    !tasksViewSrc.includes("'submitted (All Sections)'") &&
    !tasksViewSrc.includes("'0 students submitted'"),
    'TasksView computes section-accurate submission scope labels and denominator targets instead of hardcoding All Sections'
  );

  const typesSrc = fs.readFileSync(path.resolve('src/types/index.ts'), 'utf8');
  assert(
    /target_student_count\?:\s*number/.test(typesSrc),
    'Task TypeScript interface includes optional target_student_count metric'
  );

  const catDropdownSrc = fs.readFileSync(path.resolve('src/components/common/CategoryDropdown.tsx'), 'utf8');
  assert(!/<form[\s>]/.test(catDropdownSrc), 'CategoryDropdown does not nest <form> inside TasksView <form>');

  const serverSrc = fs.readFileSync(path.resolve('server.ts'), 'utf8');
  const postTasksSlice = serverSrc.slice(
    serverSrc.indexOf("app.post('/api/tasks',"),
    serverSrc.indexOf("app.patch('/api/tasks/:id/status',")
  );
  assert(
    /async function runPostResponseWork/.test(serverSrc) &&
    /runPostResponseWork\(\s*'NewTaskNotifications'/.test(postTasksSlice) &&
    /notifyNewTaskCreatedEmail\(/.test(postTasksSlice) &&
    /department_id:\s*t\.department_id/.test(postTasksSlice),
    'POST /api/tasks dispatches new task emails/Telegram/push via serverless-safe runPostResponseWork'
  );
  assert(
    /async function getTaskSubmissionMetrics/.test(serverSrc) &&
    /async function resolveAdvisorClassId/.test(serverSrc) &&
    /countsMap/.test(serverSrc) &&
    /targetsMap/.test(serverSrc) &&
    /submission_count/.test(postTasksSlice) &&
    /target_student_count/.test(postTasksSlice) &&
    /department_name:\s*departmentName/.test(postTasksSlice) &&
    /deadlineIsoForDb/.test(postTasksSlice) &&
    /ON CONFLICT DO NOTHING/.test(postTasksSlice),
    'server.ts computes scoped submission counts, advisor fallback, department_name, and UTC deadlines cleanly'
  );

  const dbSrc = fs.readFileSync(path.resolve('db.ts'), 'utf8');
  assert(
    dbSrc.includes('setTypeParser(1114,') && dbSrc.includes("replace(' ', 'T') + 'Z'"),
    'db.ts parses Postgres TIMESTAMP WITHOUT TIME ZONE (OID 1114) consistently as UTC'
  );

  const emailSvcSrc = fs.readFileSync(path.resolve('services/emailService.ts'), 'utf8');
  assert(
    /timeZone:\s*'Asia\/Kolkata'/.test(emailSvcSrc.slice(emailSvcSrc.indexOf('export async function sendNewTaskPostedEmail'), emailSvcSrc.indexOf('export async function notifyNewTaskCreatedEmail'))) &&
    /function parseDeadlineValue/.test(emailSvcSrc) &&
    /parseDeadlineValue\(deadline\)/.test(emailSvcSrc.slice(emailSvcSrc.indexOf('export async function sendTaskPendingReminderEmail'), emailSvcSrc.indexOf('export async function triggerManualTaskPendingReminders'))) &&
    /AbortSignal\.timeout/.test(emailSvcSrc) &&
    /department_id\?:\s*string \| null/.test(emailSvcSrc),
    'emailService normalizes IST deadlines across all templates, enforces fetch timeouts, and scopes department tasks'
  );

  const telegramSvcSrc = fs.readFileSync(path.resolve('services/telegramService.ts'), 'utf8');
  assert(
    /function parseDeadlineValue/.test(telegramSvcSrc) &&
    /team_submissions/.test(telegramSvcSrc.slice(telegramSvcSrc.indexOf('export async function sendGroupDeadlineAlert'), telegramSvcSrc.indexOf('export async function triggerPendingTaskReminders'))) &&
    /COALESCE\(u\.is_approved, true\) = true/.test(telegramSvcSrc.slice(telegramSvcSrc.indexOf('export async function triggerPendingTaskReminders'))),
    'telegramService normalizes IST deadlines and scopes deadline alerts/reminders across individual + team tasks'
  );
} catch (err) {
  console.error('  [ERROR] Group 8 failed:', err);
  testsFailed++;
}

// ── TEST GROUP 9: Android APK / TWA & App Store Readiness Gates ─────────────
console.log('\n--- Test Group 9: Android APK / TWA & App Store Readiness Gates ---');
try {
  const pkgJson = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
  assert(
    pkgJson.homepage === 'https://it-taskmanager.vercel.app/',
    'package.json homepage targets canonical production origin'
  );

  const webManifest = JSON.parse(fs.readFileSync(path.resolve('public/manifest.json'), 'utf8'));
  const icons = Array.isArray(webManifest.icons) ? webManifest.icons : [];
  const has192Any = icons.some((i) => i.sizes === '192x192' && i.type === 'image/png' && String(i.purpose || 'any').includes('any'));
  const has512Any = icons.some((i) => i.sizes === '512x512' && i.type === 'image/png' && String(i.purpose || 'any').includes('any'));
  const has192Mask = icons.some((i) => i.sizes === '192x192' && i.type === 'image/png' && String(i.purpose || '').includes('maskable'));
  const has512Mask = icons.some((i) => i.sizes === '512x512' && i.type === 'image/png' && String(i.purpose || '').includes('maskable'));

  let allPngDimensionsValid = icons.length >= 4;
  for (const icon of icons) {
    const relPath = String(icon.src || '').replace(/^\/+/, '');
    const fullIconPath = path.resolve('public', relPath);
    if (!fs.existsSync(fullIconPath)) {
      allPngDimensionsValid = false;
      continue;
    }
    if (icon.type === 'image/png' && /^\d+x\d+$/.test(String(icon.sizes || ''))) {
      const [expW, expH] = icon.sizes.split('x').map(Number);
      const buf = fs.readFileSync(fullIconPath);
      const isPngSig = buf.length >= 24 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
      const w = isPngSig ? buf.readUInt32BE(16) : -1;
      const h = isPngSig ? buf.readUInt32BE(20) : -1;
      if (!isPngSig || w !== expW || h !== expH) {
        allPngDimensionsValid = false;
      }
    }
  }
  assert(
    webManifest.id === '/' && has192Any && has512Any && has192Mask && has512Mask && allPngDimensionsValid,
    'public/manifest.json declares id="/" and valid PNG 192/512 any + maskable icons matching exact disk dimensions'
  );

  const assetLinks = JSON.parse(fs.readFileSync(path.resolve('public/.well-known/assetlinks.json'), 'utf8'));
  const capConfigSrc = fs.readFileSync(path.resolve('capacitor.config.ts'), 'utf8');
  const firstEntry = Array.isArray(assetLinks) ? assetLinks[0] : null;
  const assetSha = firstEntry?.target?.sha256_cert_fingerprints?.[0] || '';
  assert(
    Boolean(firstEntry) &&
    Array.isArray(firstEntry.relation) &&
    firstEntry.relation.includes('delegate_permission/common.handle_all_urls') &&
    firstEntry.target?.namespace === 'android_app' &&
    firstEntry.target?.package_name === 'com.vsbec.itvault' &&
    /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(assetSha),
    'public/.well-known/assetlinks.json declares valid com.vsbec.itvault release SHA-256 fingerprint'
  );

  const gradleSrc = fs.readFileSync(path.resolve('android/app/build.gradle'), 'utf8');
  const variablesGradleSrc = fs.readFileSync(path.resolve('android/variables.gradle'), 'utf8');
  assert(
    /appId:\s*'com\.vsbec\.itvault'/.test(capConfigSrc) &&
    /webDir:\s*'dist'/.test(capConfigSrc) &&
    !/server\s*:\s*\{[\s\S]*?\burl\s*:/.test(capConfigSrc) &&
    /applicationId\s+["']com\.vsbec\.itvault["']/.test(gradleSrc) &&
    /versionCode\s+1\b/.test(gradleSrc) &&
    /versionName\s+["']1\.0\.0["']/.test(gradleSrc) &&
    /compileSdkVersion\s*=\s*35/.test(variablesGradleSrc) &&
    /targetSdkVersion\s*=\s*35/.test(variablesGradleSrc),
    'Capacitor config & android build.gradle bundle standalone dist assets for com.vsbec.itvault (v1.0.0 / code 1)'
  );

  const appTsxSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
  const unauthIdx = appTsxSrc.indexOf('!app.token || !app.user');
  const nextReturnIdx = appTsxSrc.indexOf('\n  return (', Math.max(0, unauthIdx));
  const unauthSlice = unauthIdx !== -1 && nextReturnIdx > unauthIdx ? appTsxSrc.slice(unauthIdx, nextReturnIdx) : '';
  const serverSrc = fs.readFileSync(path.resolve('server.ts'), 'utf8');
  const vercelJson = JSON.parse(fs.readFileSync(path.resolve('vercel.json'), 'utf8'));
  const gitignoreSrc = fs.readFileSync(path.resolve('.gitignore'), 'utf8');
  const hasAssetlinksHeader = Array.isArray(vercelJson.headers) && vercelJson.headers.some((h) => String(h.source || '').includes('assetlinks'));

  assert(
    /<LegalSupportModal\b/.test(unauthSlice) &&
    /express\.static\([\s\S]*?dotfiles:\s*['"]allow['"]/.test(serverSrc) &&
    hasAssetlinksHeader &&
    /android\/app\/build\//.test(gitignoreSrc) &&
    /android\/app\/src\/main\/assets\/public\//.test(gitignoreSrc) &&
    /\*\.apk/.test(gitignoreSrc) &&
    /\*\.aab/.test(gitignoreSrc) &&
    /\*\.keystore/.test(gitignoreSrc) &&
    /dist-apk\//.test(gitignoreSrc),
    'Public legal routes, .well-known dotfile serving (Express + Vercel), and Capacitor/APK/keystore .gitignore guards are active'
  );

  const apkArtifact = path.resolve('dist-apk/IT-Vault-v1.0.0-release.apk');
  const aabArtifact = path.resolve('dist-apk/IT-Vault-v1.0.0-release.aab');
  if (fs.existsSync(apkArtifact) && fs.existsSync(aabArtifact)) {
    const apkBuf = fs.readFileSync(apkArtifact);
    const aabBuf = fs.readFileSync(aabArtifact);
    assert(
      apkBuf.length > 500000 && apkBuf[0] === 0x50 && apkBuf[1] === 0x4b &&
      aabBuf.length > 500000 && aabBuf[0] === 0x50 && aabBuf[1] === 0x4b,
      'Local standalone release APK & AAB build artifacts exist and carry valid ZIP/APK binary headers'
    );
  }
} catch (err) {
  console.error('  [ERROR] Group 9 failed:', err);
  testsFailed++;
}

// ── TEST GROUP 10: Dual-Node Load Balancer & High-Availability Failover Gates ──
(async () => {
  console.log('\n--- Test Group 10: Dual-Node Load Balancer & High-Availability Failover Gates ---');
  try {
    const esbuild = require('esbuild');
    const lbBundle = esbuild.buildSync({
      entryPoints: [path.resolve('src/utils/apiLoadBalancer.ts')],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      define: { 'import.meta.env': '{}' },
      write: false,
    });
    const mod = { exports: {} };
    const fn = new Function('exports', 'require', 'module', lbBundle.outputFiles[0].text);
    fn(mod.exports, require, mod);
    const lbMod = mod.exports;

    const parsedNodes = lbMod.parseApiNodes(' https://it-taskmanager.vercel.app/ , https://taskmanagervsbec.vercel.app , https://it-taskmanager.vercel.app ');
    assert(
      parsedNodes.length === 2 &&
      parsedNodes[0] === 'https://it-taskmanager.vercel.app' &&
      parsedNodes[1] === 'https://taskmanagervsbec.vercel.app',
      'parseApiNodes normalizes trailing slashes and deduplicates production Vercel nodes'
    );

    assert(
      lbMod.shouldEnableLoadBalancer('localhost', false) === false &&
      lbMod.shouldEnableLoadBalancer('127.0.0.1', false) === false &&
      lbMod.shouldEnableLoadBalancer('192.168.1.50', false) === false &&
      lbMod.shouldEnableLoadBalancer('it-taskmanager.vercel.app', false) === true &&
      lbMod.shouldEnableLoadBalancer('taskmanagervsbec.vercel.app', false) === true,
      'shouldEnableLoadBalancer stays off on local dev hosts and activates on both Vercel domains'
    );

    let clock = 10000;
    let node1Status = 200;
    let node2Status = 200;
    const hitUrls = [];
    const mockFetch = async (input) => {
      const url = typeof input === 'string' ? input : input.url;
      hitUrls.push(url);
      if (url.startsWith('https://it-taskmanager.vercel.app')) {
        return new Response(JSON.stringify({ node: 1 }), { status: node1Status });
      }
      if (url.startsWith('https://taskmanagervsbec.vercel.app')) {
        return new Response(JSON.stringify({ node: 2 }), { status: node2Status });
      }
      return new Response('external-ok', { status: 200 });
    };

    const balancer = lbMod.createApiLoadBalancer({
      nodes: parsedNodes,
      fetchImpl: mockFetch,
      now: () => clock,
      cooldownMs: 30000,
      stickyWriteMs: 30000,
      timeoutMs: 5000,
    });

    await balancer.fetch('/api/tasks');
    await balancer.fetch('/api/notices');
    await balancer.fetch('/api/users');
    await balancer.fetch('/api/submissions');
    assert(
      hitUrls[0] === 'https://it-taskmanager.vercel.app/api/tasks' &&
      hitUrls[1] === 'https://taskmanagervsbec.vercel.app/api/notices' &&
      hitUrls[2] === 'https://it-taskmanager.vercel.app/api/users' &&
      hitUrls[3] === 'https://taskmanagervsbec.vercel.app/api/submissions',
      'Active-active round-robin alternates API reads cleanly across Node 1 and Node 2'
    );

    hitUrls.length = 0;
    node1Status = 503;
    const failRes = await balancer.fetch('/api/bootstrap');
    const afterCooldownHitCount = hitUrls.length;
    await balancer.fetch('/api/leaderboard');
    assert(
      failRes.status === 200 &&
      afterCooldownHitCount === 2 &&
      hitUrls[0] === 'https://it-taskmanager.vercel.app/api/bootstrap' &&
      hitUrls[1] === 'https://taskmanagervsbec.vercel.app/api/bootstrap' &&
      hitUrls[2] === 'https://taskmanagervsbec.vercel.app/api/leaderboard' &&
      balancer.getSnapshot().totalFailovers === 1,
      'GET 503 triggers automatic failover to Node 2 and opens 30s circuit-breaker cooldown on Node 1'
    );

    clock += 31000;
    node1Status = 200;
    hitUrls.length = 0;
    await balancer.fetch('/api/stats/student');
    assert(
      hitUrls[0] === 'https://it-taskmanager.vercel.app/api/stats/student',
      'Circuit breaker recovers Node 1 automatically once cooldown window expires'
    );

    // Non-idempotent write must NOT double-post on 500 app error, but DOES fail over on 503 gateway failure
    hitUrls.length = 0;
    const balancer2 = lbMod.createApiLoadBalancer({
      nodes: parsedNodes,
      fetchImpl: async (input) => {
        const url = typeof input === 'string' ? input : input.url;
        hitUrls.push(url);
        if (url.startsWith('https://it-taskmanager.vercel.app')) {
          return new Response(JSON.stringify({ err: node1Status }), { status: node1Status });
        }
        return new Response(JSON.stringify({ ok: true }), { status: 201 });
      },
      now: () => clock,
    });

    node1Status = 500;
    const postAppErrRes = await balancer2.fetch('/api/tasks', { method: 'POST', body: '{}' });
    assert(
      postAppErrRes.status === 500 && hitUrls.length === 1,
      'POST /api/tasks does not double-execute on Node 2 when Node 1 returns HTTP 500'
    );

    hitUrls.length = 0;
    node1Status = 503;
    // Consume Node 2 turn so next POST starts on Node 1
    await balancer2.fetch('/api/health');
    hitUrls.length = 0;
    const postGwFailoverRes = await balancer2.fetch('/api/tasks', { method: 'POST', body: '{}' });
    const stickySnap = balancer2.getSnapshot();
    hitUrls.length = 0;
    await balancer2.fetch('/api/tasks');
    assert(
      postGwFailoverRes.status === 201 &&
      stickySnap.stickyNode === 'https://taskmanagervsbec.vercel.app' &&
      hitUrls[0] === 'https://taskmanagervsbec.vercel.app/api/tasks',
      'POST gateway 503 fails over cleanly and pins read-after-write sticky affinity for 30s cache consistency'
    );

    // External URL passthrough & caller AbortController guard
    hitUrls.length = 0;
    await balancer2.fetch('https://api.cloudinary.com/v1_1/demo/image/upload', { method: 'POST' });
    const ac = new AbortController();
    ac.abort();
    let abortedCorrectly = false;
    const hitCountBeforeAbort = hitUrls.length;
    try {
      await balancer2.fetch('/api/tasks', { signal: ac.signal });
    } catch {
      abortedCorrectly = true;
    }
    assert(
      hitCountBeforeAbort === 1 &&
      hitUrls[0] === 'https://api.cloudinary.com/v1_1/demo/image/upload' &&
      abortedCorrectly === true &&
      hitUrls.length === 1,
      'External third-party URLs pass through unmodified and caller-aborted requests do not retry'
    );

    // Codebase wiring: main.tsx, sw.js, server.ts, Capacitor native load balancer
    const mainTsxSrc = fs.readFileSync(path.resolve('src/main.tsx'), 'utf8');
    const swJsSrc = fs.readFileSync(path.resolve('public/sw.js'), 'utf8');
    const serverSrc = fs.readFileSync(path.resolve('server.ts'), 'utf8');
    const lbSrc = fs.readFileSync(path.resolve('src/utils/apiLoadBalancer.ts'), 'utf8');

    assert(
      /installApiLoadBalancer\(\)/.test(mainTsxSrc) &&
      /installNativeAppBridge\(\)/.test(mainTsxSrc) &&
      /fetchApiWithFailover/.test(swJsSrc) &&
      /taskmanagervsbec\.vercel\.app/.test(swJsSrc) &&
      /'https:\/\/taskmanagervsbec\.vercel\.app'/.test(serverSrc) &&
      /https:\/\/localhost/.test(serverSrc) &&
      /X-Served-By-Node/.test(serverSrc) &&
      /maxAge:\s*86400/.test(serverSrc),
      'Frontend main.tsx, Service Worker sw.js, and server.ts CORS/node telemetry are wired for 2-node load balancing'
    );

    assert(
      lbMod.shouldEnableLoadBalancer('localhost', false, false) === false &&
      lbMod.shouldEnableLoadBalancer('localhost', false, true) === true &&
      /isNativeCapacitorApp/.test(lbSrc),
      'Load balancer activates inside standalone Capacitor APK (localhost) while remaining disabled on local dev servers'
    );
  } catch (err) {
    console.error('  [ERROR] Group 10 failed:', err);
    testsFailed++;
  }

  // ── TEST GROUP 11: Mobile Options Menu Bar, Table Cards & Desktop Exam Lock ──
  console.log('\n--- Test Group 11: Mobile Options Menu Bar, Table Cards & Desktop Exam Lock ---');
  try {
    const esbuild = require('esbuild');
    const navBundle = esbuild.buildSync({
      entryPoints: [path.resolve('src/config/navigationConfig.ts')],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      define: { 'import.meta.env': '{}' },
      write: false,
    });
    const navMod = { exports: {} };
    const navFn = new Function('exports', 'require', 'module', navBundle.outputFiles[0].text);
    navFn(navMod.exports, require, navMod);
    const { buildMobileNavigationPlan, getHeaderTitle, matchesNavView } = navMod.exports;

    const rbacBundle = esbuild.buildSync({
      entryPoints: [path.resolve('src/lib/rbac.ts')],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      write: false,
    });
    const rbacMod = { exports: {} };
    const rbacFn = new Function('exports', 'require', 'module', rbacBundle.outputFiles[0].text);
    rbacFn(rbacMod.exports, require, rbacMod);
    const { canAccessView, canonicalizeViewId } = rbacMod.exports;

    const roleSamples = [
      { name: 'STUDENT', user: { id: 'u1', role: 'STUDENT', is_coordinator: false, full_name: 'Stu' } },
      { name: 'COORDINATOR', user: { id: 'u2', role: 'STUDENT', is_coordinator: true, full_name: 'Coord' } },
      { name: 'ADVISOR', user: { id: 'u3', role: 'CLASS_ADVISOR', full_name: 'Adv' } },
      { name: 'FACULTY', user: { id: 'u4', role: 'FACULTY', full_name: 'Fac' } },
      { name: 'HOD', user: { id: 'u5', role: 'HOD', full_name: 'Hod' } },
      { name: 'SUPREME_ADMIN', user: { id: 'u6', role: 'SUPREME_ADMIN', full_name: 'Adm' } },
      { name: 'FACULTY_STAFF', user: { id: 'u8', role: 'STAFF', full_name: 'Staff' } },
      { name: 'INDUSTRY', user: { id: 'u7', role: 'INDUSTRY', full_name: 'HR' } },
      { name: 'INDUSTRY_GUEST', user: { id: 'u9', role: 'INDUSTRY_GUEST', full_name: 'GuestHR' } },
    ];

    const routingBundle = esbuild.buildSync({
      entryPoints: [path.resolve('src/lib/routing.ts')],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      write: false,
    });
    const routeMod = { exports: {} };
    const routeFn = new Function('exports', 'require', 'module', routingBundle.outputFiles[0].text);
    routeFn(routeMod.exports, require, routeMod);
    const { parseRouteFromPath, getPathFromState } = routeMod.exports;
    const viewRouterSrc = fs.readFileSync(path.resolve('src/modules/ViewRouter.tsx'), 'utf8');

    let allRolesValid = true;
    for (const sample of roleSamples) {
      const plan = buildMobileNavigationPlan(sample.user, {
        pendingVerificationCount: 4,
        pendingIndustryCount: 2,
      });
      const nonMore = plan.primaryItems.filter((i) => !i.isMore);
      const allViews = [...nonMore.map((i) => i.view), ...plan.secondaryModules.map((i) => i.view)];
      const uniqueViews = new Set(allViews);
      if (
        plan.primaryItems.length !== 5 ||
        !plan.primaryItems[4].isMore ||
        uniqueViews.size !== allViews.length ||
        allViews.some((v) => !canAccessView(sample.user, v)) ||
        allViews.some((v) => !viewRouterSrc.includes(`case '${v}':`)) ||
        allViews.some((v) => parseRouteFromPath(getPathFromState(v, 'LEETCODE', null)).view !== v)
      ) {
        allRolesValid = false;
      }
    }
    assert(
      allRolesValid,
      'All 9 role variants have 5 unique dock slots, ViewRouter cases, RBAC & exact URL route round-trips'
    );

    const coordPlan = buildMobileNavigationPlan(roleSamples[1].user);
    const coordViews = [...coordPlan.primaryItems, ...coordPlan.secondaryModules].map((i) => i.view);
    const hodPlan = buildMobileNavigationPlan(roleSamples[4].user, { pendingIndustryCount: 3 });
    const hodViews = [...hodPlan.primaryItems, ...hodPlan.secondaryModules].map((i) => i.view);
    const adminPlan = buildMobileNavigationPlan(roleSamples[5].user, { pendingVerificationCount: 5, pendingIndustryCount: 3 });
    const adminViews = [...adminPlan.primaryItems, ...adminPlan.secondaryModules].map((i) => i.view);
    const facultyPlan = buildMobileNavigationPlan(roleSamples[6].user);
    const facultyViews = [...facultyPlan.primaryItems, ...facultyPlan.secondaryModules].map((i) => i.view);
    const guestPlan = buildMobileNavigationPlan(roleSamples[8].user);
    const guestViews = [...guestPlan.primaryItems, ...guestPlan.secondaryModules].map((i) => i.view);

    assert(
      !coordViews.includes('institutional-skill-heatmap') &&
      coordViews.includes('skill-assessment') &&
      hodViews.includes('skill-assessment') &&
      hodPlan.hiddenBadgeCount === 3 &&
      adminViews.includes('skill-assessment') &&
      adminViews.includes('leetcode-targets') &&
      adminPlan.hiddenBadgeCount === 3 &&
      facultyViews.includes('institutional-skill-heatmap') &&
      !facultyViews.includes('placement-readiness') &&
      !guestViews.includes('placement-readiness') &&
      canonicalizeViewId('industry-portal') === 'industry-dashboard' &&
      canAccessView(roleSamples[7].user, 'industry-portal') &&
      !canAccessView(roleSamples[0].user, 'coding-tests') === false &&
      canAccessView(roleSamples[0].user, 'coding-tests') &&
      !canAccessView(roleSamples[5].user, 'coding-tests') &&
      !canAccessView(roleSamples[3].user, 'skill-assessment') &&
      !canAccessView(roleSamples[3].user, 'placement-readiness') &&
      !canAccessView(roleSamples[8].user, 'placement-readiness') &&
      !canAccessView(roleSamples[4].user, 'skill-gap-analyzer') &&
      !canAccessView(roleSamples[1].user, 'my-class'),
      'Role-scoped menus & canonicalized RBAC prevent dead-ends across all 9 role variants and route aliases'
    );

    const advSample = roleSamples.find((r) => r.name === 'ADVISOR').user;
    const facSample = roleSamples.find((r) => r.name === 'FACULTY').user;
    const stuSample = roleSamples.find((r) => r.name === 'STUDENT').user;
    const advPlan = buildMobileNavigationPlan(advSample);
    const advPrimaryIcons = advPlan.primaryItems.map((i) => i.iconKey);
    const facPlanExact = buildMobileNavigationPlan(facSample);
    const facultyAuditItem = facPlanExact.secondaryModules.find((i) => i.view === 'verifications');
    const stuPlanExact = buildMobileNavigationPlan(stuSample);

    assert(
      getHeaderTitle('student-coding-assessments', false) === 'Coding Assessments' &&
      getHeaderTitle('industry-reports', true) === 'HR Reports' &&
      getHeaderTitle('users', false, 'LEETCODE', roleSamples[1].user) === 'Students' &&
      getHeaderTitle('users', false, 'LEETCODE', roleSamples[5].user) === 'User Management' &&
      getHeaderTitle('verifications', false, 'LEETCODE', facSample) === 'Proof Audits' &&
      facultyAuditItem?.iconKey === 'audit-proofs' &&
      new Set(advPrimaryIcons).size === advPrimaryIcons.length &&
      stuPlanExact.primaryItems.some((i) => i.view === 'submissions' && i.iconKey === 'submissions') &&
      matchesNavView({ view: 'leetcode-targets', aliases: ['coding-progress'] }, 'coding-progress') === true,
      'navigationConfig resolves role header titles, distinct Advisor icons, Faculty Proof Audits & route alias highlighting'
    );

    // Confirm assessments remain strictly blocked on mobile devices
    const deviceCheckSrc = fs.readFileSync(path.resolve('src/lib/deviceCheck.ts'), 'utf8');
    const skillAssSrc = fs.readFileSync(path.resolve('src/modules/assessments/SkillAssessmentView.tsx'), 'utf8');
    const codingAssSrc = fs.readFileSync(path.resolve('src/modules/assessments/StudentCodingAssessmentView.tsx'), 'utf8');
    const studentNavPlan = buildMobileNavigationPlan(roleSamples[0].user);
    const studentCodingItem = studentNavPlan.secondaryModules.find((i) => i.view === 'student-coding-assessments');
    const studentSkillItem = studentNavPlan.secondaryModules.find((i) => i.view === 'skill-assessment');
    assert(
      /mobileUARegex/.test(deviceCheckSrc) &&
      /checkIsMobileOrTablet/.test(skillAssSrc) &&
      /showMobileProhibitedModal/.test(skillAssSrc) &&
      /Assessments Cannot Be Taken on Mobile/.test(skillAssSrc) &&
      /checkIsMobileOrTablet/.test(codingAssSrc) &&
      /showMobileProhibitedModal/.test(codingAssSrc) &&
      /Coding Assessments Cannot Be Taken on Mobile/.test(codingAssSrc) &&
      studentCodingItem?.tag === 'Laptop Only' &&
      studentSkillItem?.tag === 'Laptop Only',
      'Mobile assessment test-taking stays strictly locked to Laptop/Desktop with clear mobile warnings'
    );

    const mobileNavSrc = fs.readFileSync(path.resolve('src/components/layout/MobileBottomNav.tsx'), 'utf8');
    const sidebarSrc = fs.readFileSync(path.resolve('src/components/layout/Sidebar.tsx'), 'utf8');
    const heatmapSrc = fs.readFileSync(path.resolve('src/modules/analytics/InstitutionalSkillHeatmapView.tsx'), 'utf8');
    const placementSrc = fs.readFileSync(path.resolve('src/modules/placement/PlacementReadinessView.tsx'), 'utf8');
    const codingProgSrc = fs.readFileSync(path.resolve('src/modules/coding/CodingProgressView.tsx'), 'utf8');
    const clipboardSrc = fs.readFileSync(path.resolve('src/utils/clipboard.ts'), 'utf8');
    const useAppDataSrc2 = fs.readFileSync(path.resolve('src/hooks/useAppData.ts'), 'utf8');

    assert(
      /grid-cols-2/.test(mobileNavSrc) &&
      /popstate/.test(mobileNavSrc) &&
      /dismissOptionsSheet/.test(mobileNavSrc) &&
      /commitOptionsAction/.test(mobileNavSrc) &&
      /vsbecOptionsOpen/.test(useAppDataSrc2) &&
      /onOpenLegalModal/.test(mobileNavSrc) &&
      /dark:bg-\[#121217\]/.test(sidebarSrc) &&
      /md:hidden/.test(skillAssSrc) &&
      /md:hidden/.test(heatmapSrc) &&
      /md:hidden/.test(placementSrc) &&
      /md:hidden/.test(codingProgSrc) &&
      /copyToClipboardSafe/.test(clipboardSrc),
      'Mobile Options 2-col grid, race-free history transition, dark drawer, wide table cards & safe clipboard are wired'
    );
  } catch (err) {
    console.error('  [ERROR] Group 11 failed:', err);
    testsFailed++;
  }

  // ── TEST GROUP 12: Independent Capacitor Android App (Zero Chrome/TWA) ──
  console.log('\n--- Test Group 12: Independent Capacitor Android App (Zero Chrome/TWA) ---');
  try {
    const mainActivityJava = fs.readFileSync(path.resolve('android/app/src/main/java/com/vsbec/itvault/MainActivity.java'), 'utf8');
    const androidGradle = fs.readFileSync(path.resolve('android/app/build.gradle'), 'utf8');
    const androidManifest = fs.readFileSync(path.resolve('android/app/src/main/AndroidManifest.xml'), 'utf8');
    const nativeRuntimeSrc = fs.readFileSync(path.resolve('src/utils/nativeRuntime.ts'), 'utf8');
    const pushClientSrc = fs.readFileSync(path.resolve('src/utils/pushNotificationClient.ts'), 'utf8');
    const settingsSrc = fs.readFileSync(path.resolve('src/modules/settings/SettingsView.tsx'), 'utf8');
    const useAppDataSrc = fs.readFileSync(path.resolve('src/hooks/useAppData.ts'), 'utf8');
    const tasksViewSrc = fs.readFileSync(path.resolve('src/modules/tasks/TasksView.tsx'), 'utf8');
    const portfolioSrc = fs.readFileSync(path.resolve('src/modules/portfolio/PublicStudentPortfolioView.tsx'), 'utf8');

    assert(
      !fs.existsSync(path.resolve('android-twa')) &&
      /extends\s+BridgeActivity/.test(mainActivityJava) &&
      !/androidbrowserhelper|TrustedWebActivity|customtabs\.trusted/i.test(androidManifest + androidGradle + mainActivityJava),
      'Legacy TWA/Chrome wrapper removed; Android app boots independently via Capacitor BridgeActivity'
    );

    assert(
      fs.existsSync(path.resolve('android/app/src/main/assets/public/index.html')),
      'Compiled React frontend (assets/public/index.html) is bundled directly inside the Android project'
    );

    assert(
      /getPublicWebOrigin/.test(nativeRuntimeSrc) &&
      /saveOrShareBlobNative/.test(nativeRuntimeSrc) &&
      /StatusBar\.setOverlaysWebView/.test(nativeRuntimeSrc) &&
      /backButton/.test(nativeRuntimeSrc) &&
      !/window\.location\.origin/.test(useAppDataSrc) &&
      !/window\.location\.origin/.test(tasksViewSrc) &&
      !/window\.location\.origin/.test(portfolioSrc),
      'Native runtime bridges Blob downloads, hardware Back, StatusBar & rewrites share URLs away from localhost'
    );

    assert(
      /isNativeCapacitorApp/.test(pushClientSrc) &&
      /!isNativeCapacitorApp\(\)\s*&&\s*'serviceWorker'\s+in\s+navigator/.test(settingsSrc) &&
      /adjustResize/.test(androidManifest),
      'Web Service Worker is skipped inside native APK without Settings hang and soft keyboard uses adjustResize'
    );

    const mainActivitySrc = fs.readFileSync(
      path.resolve('android/app/src/main/java/com/vsbec/itvault/MainActivity.java'),
      'utf8'
    );
    const clipboardSrc = fs.readFileSync(path.resolve('src/utils/clipboard.ts'), 'utf8');
    const nativePermModalSrc = fs.readFileSync(
      path.resolve('src/components/modals/NativePermissionsModal.tsx'),
      'utf8'
    );
    const appTsxSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf8');
    const mobileBottomNavSrc = fs.readFileSync(
      path.resolve('src/components/layout/MobileBottomNav.tsx'),
      'utf8'
    );

    assert(
      /POST_NOTIFICATIONS/.test(androidManifest) &&
      /READ_MEDIA_IMAGES/.test(androidManifest) &&
      /READ_EXTERNAL_STORAGE/.test(androidManifest) &&
      /CAMERA/.test(androidManifest) &&
      /<queries>/.test(androidManifest),
      'AndroidManifest declares Storage/Media, Camera, Notification permissions and File/Camera <queries>'
    );

    assert(
      /ClipboardManager/.test(mainActivitySrc) &&
      /copyText/.test(mainActivitySrc) &&
      /requestAllRequiredPermissions/.test(mainActivitySrc) &&
      /getPermissionsStatusJson/.test(mainActivitySrc) &&
      /openAppSettings/.test(mainActivitySrc) &&
      /showLocalNotification/.test(mainActivitySrc) &&
      /ITVaultNativeChrome/.test(clipboardSrc) &&
      /copyText/.test(clipboardSrc),
      'MainActivity exposes native ClipboardManager, runtime permission prompts, Settings launcher & local notifications'
    );

    assert(
      /NativePermissionsModal/.test(appTsxSrc) &&
      /itvault_apk_perm_prompted_v1/.test(appTsxSrc) &&
      /itvault-open-permissions-modal/.test(appTsxSrc) &&
      /onOpenPermissionsModal/.test(mobileBottomNavSrc) &&
      /NativePermissionsSettingsCard/.test(settingsSrc) &&
      /NativePermissionsSettingsCard/.test(nativePermModalSrc),
      'NativePermissionsModal auto-prompts on Android APK login and is accessible via Options sheet, SettingsView & fallback events'
    );

    assert(
      /READ_MEDIA_VISUAL_USER_SELECTED/.test(androidManifest) &&
      /requestSinglePermission/.test(mainActivitySrc) &&
      /storagePermanentlyDenied/.test(mainActivitySrc) &&
      /notificationsPermanentlyDenied/.test(mainActivitySrc) &&
      /installNativeFileInputFallbackBridge/.test(nativeRuntimeSrc) &&
      /openNativePermissionFallbackModal/.test(nativeRuntimeSrc) &&
      /notifyClipboardBlockedIfNative/.test(clipboardSrc) &&
      /anyPermanentlyDenied/.test(nativePermModalSrc) &&
      /Continue with Android System Picker Anyway/.test(nativePermModalSrc),
      'Declined/permanently-denied permissions surface contextual error fallback UI, App Settings links & file-picker recovery'
    );

    const buildGradleSrc = fs.readFileSync(path.resolve('android/app/build.gradle'), 'utf8');
    const proguardSrc = fs.readFileSync(path.resolve('android/app/proguard-rules.pro'), 'utf8');
    const splashXmlSrc = fs.readFileSync(path.resolve('android/app/src/main/res/drawable/splash.xml'), 'utf8');
    const vercelJsonSrc = fs.readFileSync(path.resolve('vercel.json'), 'utf8');
    const mainTsxSrc = fs.readFileSync(path.resolve('src/main.tsx'), 'utf8');
    const telemetrySrc = fs.readFileSync(path.resolve('src/utils/telemetry.ts'), 'utf8');
    const netBannerSrc = fs.readFileSync(path.resolve('src/components/layout/NetworkStatusBanner.tsx'), 'utf8');
    const serverSrc = fs.readFileSync(path.resolve('server.ts'), 'utf8');

    assert(
      /minifyEnabled\s+true/.test(buildGradleSrc) &&
      /shrinkResources\s+true/.test(buildGradleSrc) &&
      /resourceConfigurations/.test(buildGradleSrc) &&
      /!sw\.js:!manifest\.json/.test(buildGradleSrc) &&
      /@android\.webkit\.JavascriptInterface/.test(proguardSrc) &&
      /layer-list/.test(splashXmlSrc) &&
      fs.existsSync(path.resolve('android/app/src/main/res/drawable-nodpi/splash_crest.png')) &&
      !fs.existsSync(path.resolve('android/app/src/main/res/drawable-port-xxxhdpi')),
      'Android R8 shrinking, resource shrinking, JS bridge ProGuard keep rules & unified lightweight splash are active'
    );

    assert(
      /NetworkStatusBanner/.test(appTsxSrc) &&
      /itvault-network-state/.test(netBannerSrc) &&
      /installClientTelemetry/.test(mainTsxSrc) &&
      /\/api\/telemetry\/client-error/.test(telemetrySrc) &&
      /\/api\/telemetry\/client-error/.test(serverSrc) &&
      /\/privacy-policy/.test(serverSrc) &&
      /\/privacy-policy/.test(vercelJsonSrc),
      'Live Offline/Reconnect banner, client crash telemetry -> Sentry intake & crawler-ready /privacy-policy URL are wired'
    );

    const sidebarSrc = fs.readFileSync(path.resolve('src/components/layout/Sidebar.tsx'), 'utf8');
    const usersViewSrc = fs.readFileSync(path.resolve('src/modules/admin/UsersView.tsx'), 'utf8');
    const verificationsViewSrc = fs.readFileSync(path.resolve('src/modules/verifications/VerificationsView.tsx'), 'utf8');
    const dashboardViewSrc = fs.readFileSync(path.resolve('src/modules/dashboard/DashboardView.tsx'), 'utf8');

    assert(
      /UserCog/.test(mobileBottomNavSrc) &&
      /UserCog/.test(sidebarSrc) &&
      /UserSearch/.test(sidebarSrc) &&
      /FileCheck2/.test(sidebarSrc) &&
      /FileSearch/.test(sidebarSrc) &&
      /FileSearch/.test(mobileBottomNavSrc) &&
      /Landmark/.test(mobileBottomNavSrc) &&
      /FileBarChart/.test(mobileBottomNavSrc) &&
      /KeyRound/.test(usersViewSrc) &&
      !/Loading class records/.test(usersViewSrc) === false &&
      /animate-pulse/.test(dashboardViewSrc) &&
      /Faculty Review Only/.test(verificationsViewSrc) &&
      /Own Proof \(Advisor Verify\)/.test(verificationsViewSrc),
      'Role-specific menu icons, cold-start skeletons, KeyRound action icon & Verifications role guards are aligned'
    );
  } catch (err) {
    console.error('  [ERROR] Group 12 failed:', err);
    testsFailed++;
  } finally {
    console.log('\n==============================================================');
    console.log(`TOTAL TESTS: ${testsPassed + testsFailed} | PASSED: ${testsPassed} | FAILED: ${testsFailed}`);
    console.log('==============================================================');
    process.exit(testsFailed > 0 ? 1 : 0);
  }
})();
