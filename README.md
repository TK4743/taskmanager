<div align="center">

# TaskManager (`VSBEC IT Vault`)

**Institutional Task Governance, Proctored Coding Sandbox & LeetCode/GitHub Sync Platform actively adopted by 365+ students at V.S.B. Engineering College (SIH Top 50).**

[![Live Demo](https://img.shields.io/badge/Live_Demo-it--taskmanager.vercel.app-10B981?style=flat-square&logo=vercel&logoColor=white)](https://it-taskmanager.vercel.app)
[![React](https://img.shields.io/badge/Frontend-React_19_+_Vite_6-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Express](https://img.shields.io/badge/Backend-Express_4-000000?style=flat-square&logo=express&logoColor=white)](https://expressjs.com/)
[![PostgreSQL](https://img.shields.io/badge/Database-Supabase_PostgreSQL-3ECF8E?style=flat-square&logo=supabase&logoColor=white)](https://supabase.com/)
[![Capacitor](https://img.shields.io/badge/Android-Capacitor_6-3DDC84?style=flat-square&logo=android&logoColor=white)](https://capacitorjs.com/)
[![License](https://img.shields.io/badge/License-Proprietary-red?style=flat-square)](LICENSE.md)

</div>

---

## Visual Preview & Architecture

```mermaid
flowchart TD
    subgraph Clients ["Web SPA & Standalone Android App"]
        SPA["React 19 + Vite 6 + Tailwind CSS v4 SPA"]
        APK["Capacitor 6 Android App (com.vsbec.itvault)"]
        LB["Active-Active Dual-Node Load Balancer"]
        SPA --> LB
        APK --> LB
    end

    subgraph Backend ["Vercel Serverless Express 4 API (sin1)"]
        Auth["JWT Auth, Brevo OTP & Role-Based Access Control"]
        Sandbox["Monaco + Multi-Language Coding Sandbox"]
        Sync["LeetCode / GitHub Telemetry & Scheduled Crons"]
        Stream["SSE Event Stream & Telegram Webhook Alerts"]
    end

    subgraph Data ["Data & Cloud Integrations"]
        PG[("PostgreSQL (54 Relational Tables)")]
        Cloud["Cloudinary Media, VAPID Web Push & Sentry"]
    end

    LB --> Auth
    LB --> Sandbox
    LB --> Sync
    Auth --> PG
    Stream --> PG
    Sync --> PG
    Auth --> Cloud
```

---

## Key Features

- **Role-Scoped Institutional Governance**: Enforces strict JWT + `bcryptjs` RBAC boundaries across `SUPREME_ADMIN`, `HOD`, `CLASS_ADVISOR`, `FACULTY`, `STAFF`, `STUDENT` (with coordinator self-verification blocks), `INDUSTRY`, and `INDUSTRY_GUEST` roles (`src/lib/rbac.ts`).
- **Proctored Multi-Language Coding Sandbox**: Embeds Monaco Editor (`@monaco-editor/react`) with C, C++, Java, and Python execution against public and hidden test cases (`services/codingSandboxService.ts`), complete with desktop-only exam locks and proctoring event logging.
- **Automated LeetCode & GitHub Telemetry Sync**: Periodically synchronizes student coding progress, GitHub activity, and algorithmic benchmarks via scheduled cron jobs and `services/githubSyncService.ts` to power institutional skill heatmaps and skill-gap analytics.
- **Placement Readiness & Industry Recruitment Portal**: Generates verified placement readiness indices, shareable public student portfolios, ExcelJS workbooks, and jsPDF assessment/profile dossiers while allowing approved industry recruiters to manage postings and coding assessments.
- **High-Availability Delivery & Multi-Channel Alerts**: Routes requests across dual production Vercel nodes (`it-taskmanager.vercel.app` and `taskmanagervsbec.vercel.app`) with automatic circuit-breaker failover (`src/utils/apiLoadBalancer.ts`), Server-Sent Events (SSE), Telegram bot notifications, and VAPID Web Push.
- **Standalone Capacitor 6 Android Application**: Packages the platform as `com.vsbec.itvault` (`capacitor.config.ts`) with native permission recovery modals, offline network status banners, native share/filesystem bridges, and hardware back-button navigation.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript 5.8, Vite 6, Tailwind CSS v4, Motion, Lucide React |
| **Code Editor & Exports** | Monaco Editor (`@monaco-editor/react`), `jspdf`, `exceljs`, `xlsx`, `jszip` |
| **Backend & API** | Node.js, Express 4, Zod, JWT (`jsonwebtoken`), `bcryptjs`, `tsx` |
| **Database & Storage** | PostgreSQL (`pg` / Supabase), Cloudinary (`cloudinary`, `multer-storage-cloudinary`) |
| **Mobile Runtime** | Capacitor 6 (`@capacitor/core`, `@capacitor/android`, `@capacitor/filesystem`, `@capacitor/share`) |
| **Integrations & Ops** | Vercel Serverless (`sin1`), Telegram Bot Webhooks, Nodemailer, VAPID Web Push, Sentry (`@sentry/node`) |

---

## Author & Links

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
        <a href="https://tharunkumark4743.netlify.app/"><img src="https://img.shields.io/badge/Portfolio-0284c7?style=flat-square&logo=googlechrome&logoColor=white" alt="Portfolio" /></a>&nbsp;
        <a href="https://github.com/Tharun4743"><img src="https://img.shields.io/badge/GitHub-181717?style=flat-square&logo=github&logoColor=white" alt="GitHub" /></a>&nbsp;
        <a href="https://www.linkedin.com/in/tharunkumark4743"><img src="https://img.shields.io/badge/LinkedIn-0A66C2?style=flat-square&logo=linkedin&logoColor=white" alt="LinkedIn" /></a>&nbsp;
        <a href="https://leetcode.com/u/Tharunkumar__K/"><img src="https://img.shields.io/badge/LeetCode-FFA116?style=flat-square&logo=leetcode&logoColor=white" alt="LeetCode" /></a>&nbsp;
        <a href="mailto:tharunkumark42007@gmail.com"><img src="https://img.shields.io/badge/Email-EA4335?style=flat-square&logo=gmail&logoColor=white" alt="Email" /></a>
      </p>
    </td>
  </tr>
</table>

---

## License

Copyright (c) 2024–2026 Tharunkumar K. All Rights Reserved. Licensed under a **Proprietary and Strictly Restricted Software License** — see [LICENSE.md](LICENSE.md) for full terms.

<!--
SEO & Recruiter Metadata:
Project: TaskManager (VSBEC IT Vault)
Author: Tharunkumar K | B.Tech IT, V.S.B. Engineering College (VSBEC)
Live Demo: https://it-taskmanager.vercel.app
Role Fit: Full-Stack Software Engineer, Backend & Distributed Systems Engineer, EdTech/SaaS Platform Developer
Core Competencies: React 19, TypeScript, Express 4, PostgreSQL, RBAC Security, Proctored Coding Sandbox, Monaco Editor, Capacitor 6 Android, Vercel Serverless, Active-Active Load Balancing, Telegram Bot Webhooks, LeetCode & GitHub API Telemetry
Impact: Institutional Task Governance & LeetCode/GitHub Sync Platform actively adopted by 365+ students at VSBEC (SIH Top 50)
-->