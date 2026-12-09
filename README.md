<div align="center">

# TaskManager (`IT Vault`) — Institutional Task Governance, Coding Sandbox & LeetCode/GitHub Sync

[![React](https://img.shields.io/badge/Frontend-React_19_%2B_Vite_6-61DAFB?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript)](https://www.typescriptlang.org/)
[![Express](https://img.shields.io/badge/Backend-Express_4_%2B_Vercel_Serverless-000000?style=flat-square&logo=express)](https://expressjs.com/)
[![PostgreSQL](https://img.shields.io/badge/Database-Supabase_PostgreSQL_(55_Tables)-3ECF8E?style=flat-square&logo=supabase)](https://supabase.com/)
[![Tailwind CSS](https://img.shields.io/badge/UI-Tailwind_CSS_v4-06B6D4?style=flat-square&logo=tailwindcss)](https://tailwindcss.com/)
[![Monaco](https://img.shields.io/badge/Sandbox-Monaco_%2B_Judge0_CE-4F46E5?style=flat-square)](#)
[![Production Live](https://img.shields.io/badge/Deployment-Vercel_Live-success?style=flat-square&logo=vercel)](https://taskmanagervsbec.vercel.app/)
[![Telegram Bot](https://img.shields.io/badge/Telegram_Bot-@IT__TaskManager__Alerts__bot-26A5E4?style=flat-square&logo=telegram&logoColor=white)](https://t.me/IT_TaskManager_Alerts_bot)
[![License](https://img.shields.io/badge/License-Proprietary_%2F_Permission_Required-red?style=flat-square)](LICENSE.md)

**TaskManager (`vsbec-it-taskmanager` / IT Vault)** is a production-grade institutional academic workflow, industry recruitment, coding assessment, and developer telemetry portal engineered for the Department of Information Technology at V.S.B. Engineering College. Deployed at [taskmanagervsbec.vercel.app](https://taskmanagervsbec.vercel.app/) (serverless Express 4 wrapped via `api/index.ts` in Vercel `sin1`), it combines **React 19 + Vite 6 + Tailwind CSS v4**, **55 PostgreSQL tables** (`db.ts`), **245 Express endpoints**, a **Monaco Editor proctored coding sandbox** with **Judge0 CE failover**, live **LeetCode & GitHub telemetry sync**, **SSE real-time events**, and **Telegram Bot automation** ([`@IT_TaskManager_Alerts_bot`](https://t.me/IT_TaskManager_Alerts_bot) & [`t.me/it_taskmanager`](https://t.me/it_taskmanager)).


</div>

---

## 1. 📌 Problem Statement & Context

Higher education engineering departments and campus industry recruiters struggle with fragmented workflows:

- **Disparate Assessment Tracking**: Faculty evaluate student coding readiness, laboratory assignments, and project deliverables across disconnected spreadsheets and LMS portals without automated verification or hierarchical deadlines.
- **Unverified Coding & Portfolio Metrics**: Self-reported LeetCode milestones and GitHub commit counts lack programmatic auditing, while students lack shareable, verified public technical portfolios.
- **Absence of Industry & Coding Sandbox Integration**: Traditional academic portals lack native proctored coding assessments, industry job/internship postings, skill-gap heatmaps, and multi-tier institutional governance.

---

## 2. 🔍 Existing Solutions & Critical Gaps

| Existing Approach | Operational Mechanism | Critical Failure Points |
| :--- | :--- | :--- |
| **Google Classroom / Moodle** | Generic LMS assignment dropbox | Zero native GitHub/LeetCode sync, no Monaco coding sandbox, no Telegram automation or institutional skill heatmap. |
| **Manual Google Sheets / Forms** | Spreadsheet-based student self-reporting | Prone to falsified metrics, concurrent edit conflicts, zero cryptographic audit trails or automated cron reminders. |
| **Commercial HRMS Portals** | Enterprise workforce software | Rigid non-academic hierarchies with no student batch/section governance (`CLASS_ADVISOR`, `HOD`, `INDUSTRY`). |

---

## 3. 💡 Proposed Solution & Architectural Innovation

TaskManager (`IT Vault`) unifies academic governance, proctored coding evaluation, and placement readiness in one modular platform:

- **Live Algorithmic & Dual-Repo GitHub Telemetry**: Scheduled crons (`/api/cron/*`, `.github/workflows/auto-backup.yml`) and `services/githubSyncService.ts` synchronize LeetCode problem metrics and GitHub commits across student cohorts and store JSON backups in `backups/` and `leetcode/`.
- **Multi-Role Institutional & Industry RBAC**: Enforces JWT + `bcryptjs` role boundaries across `SUPREME_ADMIN`, `HOD`, `CLASS_ADVISOR`, `FACULTY`, `STAFF`, `STUDENT` (with `is_coordinator`), `INDUSTRY`, and `INDUSTRY_GUEST`.
- **Monaco Proctored Coding Sandbox (`services/codingSandboxService.ts`)**: Runs multi-language code locally (`gcc`, `g++`, `javac`, `python` with 4s/6s execution limits) and automatically fails over to **Judge0 CE** (`ce.judge0.com`) with tabular/proctoring event tracking.
- **SSE Events, Telegram Webhooks (`@IT_TaskManager_Alerts_bot`), Web Push & Sentry**: Combines real-time Server-Sent Events (`GET /api/stream/events`), Telegram interactive bot webhooks ([`@IT_TaskManager_Alerts_bot`](https://t.me/IT_TaskManager_Alerts_bot) & [`t.me/it_taskmanager`](https://t.me/it_taskmanager) via `/api/telegram/webhook`), VAPID Web Push, Brevo email OTP signup, ExcelJS/jsPDF reports, and `@sentry/node` monitoring.

---

## 4. ⚙️ Technical Approach & System Architecture

```mermaid
flowchart TD
    subgraph Client ["React 19 + Vite 6 + Tailwind v4 SPA (src/modules/)"]
        Academic["Academic Views (dashboard, tasks, classes, submissions)"]
        Coding["Monaco Coding Tests & Skill Gap (coding-tests, placement-readiness)"]
        Industry["Corporate HR Portal (industry-postings, industry-reports)"]
        PublicPort["Public Student Portfolio (/p/:regno)"]
    end

    subgraph Gateway ["Vercel Serverless Express 4 (api/index.ts -> server.ts, sin1)"]
        Auth["JWT Auth + Brevo Signup OTP + RBAC Guards"]
        SSE["SSE Event Stream (/api/stream/events) & Telegram Webhook"]
        Sandbox["Coding Sandbox (services/codingSandboxService.ts -> Judge0 CE)"]
        Telemetry["LeetCode / GitHub Sync & Crons (/api/cron/*)"]
    end

    subgraph Data ["PostgreSQL & External Services"]
        PG[("PostgreSQL (db.ts — 55 Tables)")]
        Cloud["Cloudinary CDN + Brevo Email + VAPID Push + Sentry"]
    end

    Academic --> Auth
    Coding --> Sandbox
    Industry --> Auth
    PublicPort --> Auth
    Auth --> PG
    SSE --> PG
    Telemetry --> PG
    Auth --> Cloud
```

### 📐 High-Level Architectural Flowchart:

- **`api/index.ts` & `vercel.json`**: Exports the Express app (`server.ts`) as a Vercel Serverless Function configured in `sin1` (`maxDuration: 60`, `memory: 1024`) with 3 scheduled cron triggers (`/api/cron/morning-sync`, `/api/cron/morning-summary`, `/api/cron/sync-coding-progress`).
- **`db.ts` & `db/schema.sql`**: Manages 55 relational tables in `db.ts` (including `company_profiles`, `industry_postings`, `coding_assessments`, `coding_submissions`, `coding_proctoring_events`, `skill_gap_recommendations`, and `student_signup_otps`) with fast schema-existence checks and sync locks, alongside a 10-table base DDL in `db/schema.sql`.
- **`services/codingSandboxService.ts` & `services/githubSyncService.ts`**: Executes sandboxed student assessments locally with Judge0 CE fallback and runs dual-repo (`TK4743/taskmanager` & `Tharun4743/taskmanager`) GitHub telemetry syncs.

---

## 5. 📈 Quantifiable Impact & Measurable Benefits

- **Unified Full-Stack Coverage**: Consolidates **245 API routes**, **55 PostgreSQL tables**, **13 backend service modules**, academic task tracking, and recruiter portals into a single deployable repository.
- **Automated Daily Snapshots & Telemetry**: GitHub Actions (`.github/workflows/auto-backup.yml`) executes 4 scheduled runs per day alongside Vercel cron jobs to maintain continuous LeetCode/GitHub snapshots and database backups.
- **Zero-Install Coding Evaluation**: Built-in `@monaco-editor/react` coding tests with Judge0 CE failover eliminate external coding-judge tab switching during lab and placement assessments.
- **Institutional Skill Analytics & Portfolios**: Generates ExcelJS workbooks, jsPDF candidate reports, department skill-gap heatmaps, and live `/p/:regno` student portfolios.

---

## 6. 🚀 Feasibility, Operational Viability & Scalability

- **Hosting & Infrastructure**: Deployed natively on **Vercel Serverless** (`sin1` region, `api/index.ts` wrapper, `isVercel` guard skipping long-lived `setInterval` daemons) backed by **Supabase PostgreSQL** transaction poolers and Sentry error telemetry.
- **Security & Validation**: Enforces `zod` schema validation, `bcryptjs` password hashing, signed JWT auth, parameterized `pg` queries, `helmet`/`cors` headers, and static/esbuild RBAC security verification via `npm test` (`tsx scripts/verify_runtime.ts` and `scripts/run_regression_suite.cjs`).
- **Modular Codebase**: React 19 UI is organized across `src/modules/` with code-split Vite chunks, enabling independent updates across academic, coding-sandbox, and industry workspaces.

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
        • 🏛️ <b>VSBEC IT Vault (TaskManager)</b> — Institutional Task Governance, Coding Sandbox &amp; LeetCode/GitHub Sync &nbsp;<a href="https://github.com/Tharun4743/taskmanager"><img src="https://img.shields.io/badge/Code-181717?style=flat-square&logo=github&logoColor=white" alt="Code" /></a>&nbsp;<a href="https://taskmanagervsbec.vercel.app/"><img src="https://img.shields.io/badge/Live_Demo-10B981?style=flat-square&logo=vercel&logoColor=white" alt="Live Demo" /></a><br/>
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
