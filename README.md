<div align="center">

# TaskManager (`IT Vault`) — Institutional Task Governance, Coding Sandbox & Standalone Android App

[![React](https://img.shields.io/badge/Frontend-React_19_%2B_Vite_6-61DAFB?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![Express](https://img.shields.io/badge/Backend-Express_4_%2B_Vercel_Serverless-000000?style=flat-square&logo=express)](https://expressjs.com/)
[![PostgreSQL](https://img.shields.io/badge/Database-Supabase_PostgreSQL_(53_Tables)-3ECF8E?style=flat-square&logo=supabase)](https://supabase.com/)
[![Tailwind CSS](https://img.shields.io/badge/UI-Tailwind_CSS_v4-06B6D4?style=flat-square&logo=tailwindcss)](https://tailwindcss.com/)
[![Capacitor Android](https://img.shields.io/badge/Android-Capacitor_6_APK%2FAAB_(SDK_35)-3DDC84?style=flat-square&logo=android&logoColor=white)](#)
[![Monaco](https://img.shields.io/badge/Sandbox-Monaco_%2B_Judge0_CE-4F46E5?style=flat-square)](#)
[![Production Live](https://img.shields.io/badge/Deployment-Dual_Vercel_LB-success?style=flat-square&logo=vercel)](https://it-taskmanager.vercel.app/)
[![Telegram Bot](https://img.shields.io/badge/Telegram_Bot-@IT__TaskManager__Alerts__bot-26A5E4?style=flat-square&logo=telegram&logoColor=white)](https://t.me/IT_TaskManager_Alerts_bot)
[![License](https://img.shields.io/badge/License-Proprietary_%2F_Permission_Required-red?style=flat-square)](LICENSE.md)

**TaskManager (`vsbec-it-taskmanager` / VSBEC IT Vault, `com.vsbec.itvault`)** is a production-grade institutional academic workflow, industry recruitment, coding assessment, developer telemetry, and standalone Android platform engineered for the Department of Information Technology at V.S.B. Engineering College. Active-active load balanced across [it-taskmanager.vercel.app](https://it-taskmanager.vercel.app/) and [taskmanagervsbec.vercel.app](https://taskmanagervsbec.vercel.app/) (serverless Express 4 wrapped via `api/index.ts` in Vercel `sin1`), it combines **React 19 + Vite 6 + Tailwind CSS v4**, a **standalone Capacitor 6 Android app (`1.97 MB` R8 APK / `2.54 MB` AAB)**, **53 PostgreSQL tables** (`db.ts`), **259 HTTP route handlers**, a **Monaco Editor proctored coding sandbox** with **Judge0 CE failover**, live **LeetCode & GitHub telemetry sync**, **SSE real-time events**, and **Telegram Bot automation** ([`@IT_TaskManager_Alerts_bot`](https://t.me/IT_TaskManager_Alerts_bot) & [`t.me/it_taskmanager`](https://t.me/it_taskmanager)).

</div>

---

## 1. 📌 Problem Statement & Context

Higher education engineering departments and campus industry recruiters struggle with fragmented workflows:

- **Disparate Assessment Tracking**: Faculty evaluate student coding readiness, laboratory assignments, and project deliverables across disconnected spreadsheets and LMS portals without automated verification or hierarchical deadlines.
- **Unverified Coding & Portfolio Metrics**: Self-reported LeetCode milestones and GitHub commit counts lack programmatic auditing, while students lack shareable, verified public technical portfolios.
- **Absence of Industry, Mobile & Proctored Coding Integration**: Traditional academic portals lack native mobile apps with reliable offline detection, role-tailored governance, proctored desktop-locked assessments, and corporate hiring pipelines.

---

## 2. 🔍 Existing Solutions & Critical Gaps

| Existing Approach | Operational Mechanism | Critical Failure Points |
| :--- | :--- | :--- |
| **Google Classroom / Moodle** | Generic LMS assignment dropbox | Zero native GitHub/LeetCode sync, no Monaco coding sandbox, no Telegram automation or institutional skill heatmap. |
| **Manual Google Sheets / Forms** | Spreadsheet-based student self-reporting | Prone to falsified metrics, concurrent edit conflicts, zero cryptographic audit trails or automated cron reminders. |
| **Browser-Dependent Web Wrappers (TWA)** | Launches Chrome Custom Tabs over a URL | Requires external browser dependency, lacks native permission fallback UX, misses local storage/clipboard bridges, and drops on spotty campus networks. |
| **Commercial HRMS Portals** | Enterprise workforce software | Rigid non-academic hierarchies with no student batch/section governance (`CLASS_ADVISOR`, `FACULTY`, `HOD`, `INDUSTRY`). |

---

## 3. 💡 Proposed Solution & Architectural Innovation

TaskManager (`IT Vault`) unifies academic governance, proctored coding evaluation, placement readiness, and standalone Android access in one modular platform:

- **Standalone Capacitor 6 Android App (`com.vsbec.itvault`, `v1.0.0`)**: Runs completely independently of Chrome via Capacitor `BridgeActivity` (`android/`), compiled with R8 code & resource shrinking (`1.97 MB` release APK / `2.54 MB` release AAB, `targetSdkVersion 35`). Exposes native Android bridges (`MainActivity.java`) for runtime Storage/Media/Camera/Notifications permissions with permanent-denial App Settings recovery (`NativePermissionsModal.tsx`), native Clipboard, Share/Save (`@capacitor/filesystem`, `@capacitor/share`), hardware Back routing, persistent cold-start UI caching, and a live `NetworkStatusBanner`.
- **Active-Active 2-Node Load Balancer & Failover (`src/utils/apiLoadBalancer.ts`, `public/sw.js`)**: Alternates read requests cleanly across `it-taskmanager.vercel.app` and `taskmanagervsbec.vercel.app` with automatic `502`/`503`/`429` failover, a `30s` circuit-breaker cooldown per unhealthy node, read-after-write sticky node affinity for cache consistency, and `<link rel="preconnect">` readiness.
- **Role-Scoped RBAC, Navigation & Laptop-Only Exam Locks (`src/lib/rbac.ts`, `src/config/navigationConfig.ts`)**: Enforces JWT + `bcryptjs` role boundaries across `SUPREME_ADMIN`, `HOD`, `CLASS_ADVISOR`, `FACULTY`, `STAFF`, `STUDENT` (with `is_coordinator` blocking own-proof verification), `INDUSTRY`, and `INDUSTRY_GUEST`. Desktop sidebars, mobile 5-slot docks, options launchers, and action icons strictly reflect each role's allowed actions, while student MCQ and coding exams remain locked exclusively to Laptop/Desktop browsers on mobile.
- **Live Algorithmic & Dual-Repo GitHub Telemetry**: Scheduled crons (`/api/cron/*`, `.github/workflows/auto-backup.yml`) and `services/githubSyncService.ts` synchronize LeetCode problem metrics and GitHub commits across student cohorts and store JSON snapshots in `backups/` and `leetcode/`.
- **Monaco Proctored Coding Sandbox (`services/codingSandboxService.ts`)**: Runs multi-language code locally (`gcc`, `g++`, `javac`, `python` with execution limits) and automatically fails over to **Judge0 CE** (`ce.judge0.com`) with tab-switch/proctoring event tracking.
- **SSE Events, Telegram Webhooks, Web Push & Telemetry**: Combines Server-Sent Events (`GET /api/stream/events`), Telegram interactive webhooks ([`@IT_TaskManager_Alerts_bot`](https://t.me/IT_TaskManager_Alerts_bot) via `/api/telegram/webhook`), VAPID Web Push, Brevo 6-digit email OTP signup, ExcelJS/jsPDF reports, and `@sentry/node` client crash telemetry (`POST /api/telemetry/client-error`).

---

## 4. ⚙️ Technical Approach & System Architecture

```mermaid
flowchart TD
    subgraph Clients ["Web SPA & Standalone Android Clients"]
        SPA["React 19 + Vite 6 + Tailwind v4 SPA (18 src/modules/)"]
        APK["Capacitor 6 Android APK/AAB (com.vsbec.itvault, SDK 35)"]
        LB["2-Node Load Balancer + Offline Banner + Role Navigation"]
        SPA --> LB
        APK --> LB
    end

    subgraph Gateway ["Active-Active Vercel Serverless Express 4 (sin1)"]
        Auth["JWT Auth + Brevo OTP + Strict RBAC Guards"]
        SSE["SSE Stream (/api/stream/events) & Telegram Webhook"]
        Sandbox["Coding Sandbox (services/codingSandboxService.ts -> Judge0 CE)"]
        Telemetry["LeetCode / GitHub Sync, Telemetry & Crons (/api/cron/*)"]
    end

    subgraph Data ["PostgreSQL & External Services"]
        PG[("Supabase PostgreSQL (db.ts — 53 Tables)")]
        Cloud["Cloudinary CDN + Brevo Email + VAPID Push + Sentry"]
    end

    LB --> Auth
    LB --> Sandbox
    LB --> Telemetry
    Auth --> PG
    SSE --> PG
    Telemetry --> PG
    Auth --> Cloud
```

### 📐 High-Level Architectural Flowchart:

- **`api/index.ts`, `server.ts` & `vercel.json`**: Exports the Express app (`259` HTTP route handlers across `/api/*` and legal endpoints including crawler-ready `GET /privacy-policy`) as a Vercel Serverless Function configured in `sin1` (`maxDuration: 60`, `memory: 1024`) with 3 scheduled cron triggers (`/api/cron/morning-sync`, `/api/cron/morning-summary`, `/api/cron/sync-coding-progress`).
- **`capacitor.config.ts` & `android/`**: Packages the compiled frontend (`dist/`) inside `com.vsbec.itvault` (`v1.0.0`, `minSdkVersion 24`, `targetSdkVersion 35`) using ProGuard keep rules (`android/app/proguard-rules.pro`), R8 resource shrinking (`minifyEnabled true`, `shrinkResources true`), unified lightweight XML splash (`res/drawable/splash.xml`), and clean APK/AAB signing.
- **`db.ts` & `db/schema.sql`**: Manages **53 PostgreSQL relational tables** in `db.ts` (including `company_profiles`, `industry_postings`, `coding_assessments`, `coding_submissions`, `coding_proctoring_events`, `skill_gap_recommendations`, and `student_signup_otps`) with fast schema-existence checks and sync locks, alongside the base DDL in `db/schema.sql`.
- **`services/` (13 Modules)**: Dedicated backend modules covering coding sandboxes, coding telemetry, automated DB backups, Brevo email alerts, dual-repo GitHub sync, HR reports, Cloudinary image cleanup, in-app notifications, VAPID Web Push, Sentry error tracking, student directories, deadline backups, and Telegram bot broadcasting.

---

## 5. 📈 Quantifiable Impact & Measurable Benefits

- **Unified Full-Stack Coverage**: Consolidates **259 HTTP handlers** (`server.ts`), **53 PostgreSQL tables** (`db.ts`), **13 backend service modules** (`services/`), and **18 modular React views** (`src/modules/`) into one deployable codebase.
- **57% Smaller Standalone Android Release**: R8 shrinking, resource pruning, and unified splash assets reduce the signed Android build to a **`1.97 MB` release APK** and **`2.54 MB` release AAB** supporting both 32-bit and 64-bit architectures (`0` native `.so` dependencies).
- **153 Automated Verification Gates**: Enforced via `node scripts/run_regression_suite.cjs` (**153** end-to-end architectural, security, RBAC, load-balancer failover, mobile navigation, and APK manifest/ProGuard checks) alongside `npm test` (`tsx scripts/verify_runtime.ts`) and TypeScript checks (`npm run lint`).
- **Automated Daily Snapshots & Institutional Reporting**: GitHub Actions (`.github/workflows/auto-backup.yml`) runs 4 daily backup/sync jobs alongside Vercel crons, ExcelJS workbooks, jsPDF dossier exports, and shareable `/p/:regno` student portfolios.

---

## 6. 🚀 Feasibility, Operational Viability & Scalability

- **High-Availability Hosting**: Deployed across two synced Vercel Serverless production nodes (`it-taskmanager.vercel.app` & `taskmanagervsbec.vercel.app` in `sin1`) backed by **Supabase PostgreSQL** connection pooling and `@sentry/node` client/server observability.
- **Mobile Store Distribution Readiness**: Packaged for Indus Appstore (PhonePe), Google Play Console (`.aab` + `docs/PLAY_CONSOLE_DATA_SAFETY.md`), Huawei AppGallery, and direct institutional GitHub Releases (`docs/INDUS_APPSTORE_LAUNCH.md`), backed by live `/privacy-policy` and in-app legal/permission controls.
- **Security & Validation**: Enforces `zod` schema validation, `bcryptjs` password hashing, signed JWT auth, parameterized `pg` queries, `helmet`/strict origin `cors` headers (including Capacitor `capacitor://localhost` & `https://localhost`), and static/runtime RBAC test verification.

---

## Author & Engineering Credentials

<table border="0" itemscope itemtype="https://schema.org/Person">
  <tr>
    <td width="130" align="center" valign="middle">
      <img src="https://github.com/Tharun4743.png" width="105" style="border-radius: 6px;" alt="Tharunkumar K — Full Stack Developer & AI Systems Engineer at V.S.B. Engineering College" title="Tharunkumar K — V.S.B. Engineering College (VSBEC)" itemprop="image" />
    </td>
    <td>
      <h3 itemprop="name">Tharunkumar K</h3>
      <p>
        <b itemprop="jobTitle">Full-Stack Systems Engineer &amp; AI/ML Developer</b> | <b>V.S.B. Engineering College (VSBEC)</b><br/>
        🎓 <b>B.Tech in Information Technology</b> — <b>V.S.B. Engineering College, Karur</b> (Batch 2024–2028)<br/>
        💼 <b>Full-Stack Engineering Intern</b> — <b>Neura Global</b> (Certificate ID: <code>NG/SIP/2026/015</code>) · <b>Software Intern</b> — <b>Infosys Springboard</b><br/>
        🏆 <b>1st Place Winner</b> — <b>Code Thugs 2K26</b> | 🥉 <b>3rd Prize</b> — <b>Neural Minds AI/ML Hackathon</b><br/>
        🇮🇳 <b>National Finalist</b> — <b>Odoo × NMIT 2026 &amp; India Innovates 2026</b> | 🚀 <b>SIH 2025 &amp; 2026 Top 50 Nominee</b>
      </p>
      <p>
        🚀 <b>Flagship Engineering Systems:</b><br/>
        • ⚡ <b>GOAT Code Editor (GOAT-CE)</b> — Real-Time Collaborative Web IDE, WebRTC Voice Mesh &amp; AI &nbsp;<a href="https://github.com/Tharun4743/GOAT-CE"><img src="https://img.shields.io/badge/Code-181717?style=flat-square&logo=github&logoColor=white" alt="Code" /></a>&nbsp;<a href="https://goatcode-editor.onrender.com"><img src="https://img.shields.io/badge/Live_Demo-10B981?style=flat-square&logo=vercel&logoColor=white" alt="Live Demo" /></a><br/>
        • 🏛️ <b>VSBEC IT Vault (TaskManager)</b> — Institutional Task Governance, Coding Sandbox &amp; Standalone Android App &nbsp;<a href="https://github.com/Tharun4743/Taskmanager"><img src="https://img.shields.io/badge/Code-181717?style=flat-square&logo=github&logoColor=white" alt="Code" /></a>&nbsp;<a href="https://it-taskmanager.vercel.app/"><img src="https://img.shields.io/badge/Live_Demo-10B981?style=flat-square&logo=vercel&logoColor=white" alt="Live Demo" /></a><br/>
        • 🔍 <b>FINDORA AI</b> — 6-Signal Campus Lost &amp; Found Intelligence Network &amp; Telegram Bot &nbsp;<a href="https://github.com/Tharun4743/findora-ai"><img src="https://img.shields.io/badge/Code-181717?style=flat-square&logo=github&logoColor=white" alt="Code" /></a>&nbsp;<a href="https://findoravsbec.vercel.app"><img src="https://img.shields.io/badge/Live_Demo-10B981?style=flat-square&logo=vercel&logoColor=white" alt="Live Demo" /></a><br/>
        • 🧠 <b>TK-Vault (AURA)</b> — Sovereign Document Intelligence &amp; Air-Gapped Local RAG Engine &nbsp;<a href="https://github.com/Tharun4743/TK-Vault"><img src="https://img.shields.io/badge/Code-181717?style=flat-square&logo=github&logoColor=white" alt="Code" /></a><br/>
        • 🛡️ <b>SecureMailScope</b> — AI-Assisted Cryptographic Email Security Posture Engine &amp; MV3 Extension &nbsp;<a href="https://github.com/Tharun4743/SecureMailScope"><img src="https://img.shields.io/badge/Code-181717?style=flat-square&logo=github&logoColor=white" alt="Code" /></a>
      </p>
      <p>
        <a href="https://tharunkumark4743.netlify.app/"><img src="https://img.shields.io/badge/Portfolio-0284c7?style=flat-square&logo=googlechrome&logoColor=white" alt="Portfolio" /></a>&nbsp;
        <a href="https://github.com/Tharun4743"><img src="https://img.shields.io/badge/GitHub-181717?style=flat-square&logo=github&logoColor=white" alt="GitHub" /></a>&nbsp;
        <a href="https://www.linkedin.com/in/tharunkumark4743"><img src="https://img.shields.io/badge/LinkedIn-0A66C2?style=flat-square&logo=linkedin&logoColor=white" alt="LinkedIn" /></a>&nbsp;
        <a href="https://leetcode.com/u/Tharunkumar__K/"><img src="https://img.shields.io/badge/LeetCode-FFA116?style=flat-square&logo=leetcode&logoColor=white" alt="LeetCode" /></a>&nbsp;
        <a href="mailto:tharunkumark42007@gmail.com"><img src="https://img.shields.io/badge/Email-EA4335?style=flat-square&logo=gmail&logoColor=white" alt="Email" /></a>
      </p>
    </td>
  </tr>
</table>
