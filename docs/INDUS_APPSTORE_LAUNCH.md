# Indus Appstore (PhonePe) Launch Kit — VSBEC IT Vault

Complete copy-paste submission guide and verified metadata for **Indus Appstore / PhonePe Appstore Developer Console** (https://developer.phonepeappstore.com).

---

## 1. Upload Package (Verified Build Ready)
Upload either format from `dist-apk\`:
- **Recommended Bundle (`.aab`):** `dist-apk\IT-Vault-v1.0.0-release.aab`
- **Direct Installer (`.apk`):** `dist-apk\IT-Vault-v1.0.0-release.apk`
- **Package Name:** `com.vsbec.itvault`
- **Version Name / Code:** `1.0.0` (Version Code `1`)
- **Min SDK / Target SDK:** Android 7.0 (API `24`) / Android 15 (API `35`)
- **Signing Certificate SHA-256:** `7A:AA:B3:CB:AD:99:84:7D:82:E2:2A:F9:D3:77:EF:FE:B9:7F:33:47:FB:E6:D4:A1:5D:8A:20:C1:90:F9:EC:B2`

> **Important:** Keep `dist-apk\itvault-release.keystore` backed up safely outside Git. Every future app update must be signed with this same keystore.

---

## 2. Store Listing Details (Copy-Paste Ready)
- **App Title:** `VSBEC IT Vault`
- **Primary Category:** `Education`
- **App Type / Pricing:** `Free` (No Ads / No In-App Purchases)
- **Developer / Account Name:** `Tharunkumar K`
- **Support Email:** `tharunkumark42007@gmail.com`
- **Developer Portfolio / Contact URL:** `https://tharunkumark4743.netlify.app/`
- **App Website URL:** `https://it-taskmanager.vercel.app/`
- **Privacy Policy URL:** `https://it-taskmanager.vercel.app/privacy-policy`
- **Short Description (`92 / 200` chars):**
  `Academic tasks, proof verification, LeetCode/GitHub tracking & placement readiness portal.`

- **Full Description (`1,341 / 4,000` chars):**
  ```text
  VSBEC IT Vault is a comprehensive academic workflow, coding progress, and placement readiness platform built for students, faculty, and hiring partners.

  CORE ACADEMIC & COHORT FEATURES:
  • Academic Tasks & Proof Submissions: View class assignments with live IST deadlines, collaborate in teams, upload screenshot or PDF proofs, and monitor verification status in real time.
  • Role-Based Portals: Dedicated dashboards and workflows for Students, Student Coordinators, Class Advisors, Faculty, Heads of Department, Admins, and Corporate Hiring Partners.
  • LeetCode & GitHub Habit Tracking: Automated daily & weekly coding consistency tracking, class leaderboards, and Excel analytics exports.
  • Institutional Notice Board & Alerts: Timely announcements paired with Telegram lock-screen notifications, deadline reminders, and an automatic offline/reconnect indicator.
  • Placement Readiness & Skill Gap Insights: 4-pillar placement eligibility scorecard, shareable student portfolio links, internship/job drives, and competency gap analysis.
  • Fair Exam Integrity: Review assessment results and remedial guides on mobile while keeping proctored MCQ and coding tests locked exclusively to Laptop/Desktop browsers.

  SUPPORT & PRIVACY:
  Developer: Tharunkumar K
  Contact Email: tharunkumark42007@gmail.com
  Website: https://tharunkumark4743.netlify.app/
  ```

---

## 3. Store Graphics & Screenshots Ready
Generated in `dist-apk\indus-store-kit\`:
- **App Icon (`512 x 512` PNG):** `dist-apk\indus-store-kit\icon-512.png`
- **Feature Graphic (`1024 x 500` PNG):** `dist-apk\indus-store-kit\feature-banner-1024x500.png` (Light cobalt-indigo theme)
- **Light-Theme Device Screenshots (`1080 x 1920` PNG, ready for upload):**
  1. `dist-apk\indus-store-kit\screenshots\01-dashboard-overview-1080x1920.png` — Live Class Dashboard & Achievement Analyzer
  2. `dist-apk\indus-store-kit\screenshots\02-modules-launcher-1080x1920.png` — Role-Scoped Options & Modules Grid (`Laptop Only` exam guards)
  3. `dist-apk\indus-store-kit\screenshots\03-portal-signin-1080x1920.png` — Light-Theme Unified Institutional Login & Role Portal

---

## 4. Permission Rationales & Test Account Note for App Reviewers
- **Storage / Photos & Media (`READ_MEDIA_IMAGES`, `READ_MEDIA_VISUAL_USER_SELECTED`, `READ_EXTERNAL_STORAGE`):** Used only when a user uploads assignment proof screenshots/PDFs or exports reports.
- **Notifications (`POST_NOTIFICATIONS`):** Used for academic alerts and deadline reminders.
- **Camera (`CAMERA`, optional):** Used if a student chooses to capture a proof photo directly.
- **Reviewer Demo Credentials Note:** In the Developer Console "Review Notes" box, provide a temporary non-admin demo account login (and mark assessments as *"Laptop-required view-only on mobile"* so reviewers understand why test-taking displays the Laptop Required notice).

---

## 5. Step-by-Step Indus Appstore Upload Checklist
1. Sign in to **Indus Appstore Developer Console** (free registration with Indian mobile OTP + PAN/individual KYC).
2. Click **Add New App** -> Choose **Upload APK / AAB** (upload `dist-apk\IT-Vault-v1.0.0-release.aab` or `.apk`).
3. Fill App Details, Category (`Education`), Privacy Policy URL (`https://it-taskmanager.vercel.app/privacy-policy`), and descriptions above.
4. Upload `icon-512.png`, `feature-banner-1024x500.png`, and at least 3 portrait phone screenshots.
5. Enable Indus Console's optional auto-translation for Tamil / Hindi / regional listings (review translated title `VSBEC IT Vault` stays unchanged).
6. Submit for review (typical review turnaround: 24–72 hours).
