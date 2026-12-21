# Portable Job Copilot Starter

A clean, role-agnostic local job application workspace that works for **any profession** (software, healthcare, finance, design, marketing, operations, engineering, teaching, sales, etc.).

Contains **zero** pre-loaded job roles, job descriptions, personal details, credentials, browser cookies, or application history.

## Quick Start (5 Minutes)

### 1. Install Dependencies
Make sure you have **Node.js 20+** installed. Open a terminal in this folder:
```bash
npm install
npx playwright install chromium
```
*(Or skip `npx playwright install chromium` if you already have Google Chrome installed — the autofill launcher automatically uses system Chrome first.)*

### 2. Add Your Profile & CV
1. Drop your master CV PDF into the `cv/` folder (e.g. `cv/Alex_Smith_CV.pdf`).
2. Edit `config/profile.json` with:
   - Your name, email, phone, location, LinkedIn / portfolio links
   - `cv.masterFile` and `cv.uploadFilename`
   - `preferences.targetRoles`, `searchKeywords`, `searchLocation`, `excludeKeywords`
   - Your own `salaryExpectation`, `noticePeriod`, `requiresVisaSponsorship`, and `workAuthorizationNote`
   - Your own first-person `answers` (`summary`, `motivation`, `recentProjectOrAchievement`, `stakeholderExample`) used for open-ended text fields on application forms

### 3. (Optional) Connect Gmail for Outcome Sync & Direct Email Apply
Copy `.env.example` to `.env.local` and fill in:
```env
JOB_COPILOT_PORT=4456
GMAIL_USER=your.email@gmail.com
GMAIL_APP_PASSWORD=your16charapppassword
```
> Use a **Google App Password** (Google Account → Security → 2-Step Verification → App passwords), never your main password.

### 4. Start the Local Dashboard
```bash
npm start
```
Open **http://127.0.0.1:4456** in your browser.

## What's Included
- **Responsive Applied Roles & Outcome Tracker** (`#appliedroles`) — paired desktop columns (`Company · Role`, `Applied · Channel`, `Match`, `Status · Reason`, `Actions`), automatic mobile card layout, clickable KPI cards, outcome filter pills, inline status dropdown, expandable email evidence drawer, editable reason/feedback notes, and CSV export.
- **Gmail Outcome Sync** (`npm run sync-emails` or the **Sync Gmail Outcomes** button) — scans `[Gmail]/All Mail` via IMAP and classifies replies into `Awaiting Response`, `Interview`, `Assessment`, `Offer`, `Interview Lost`, `Not Selected`, and `Email Bounced`.
- **Configurable Job Discovery** (`npm run discover`) — pulls fresh LinkedIn guest job listings matching **your** `searchKeywords`, `searchLocation`, and `excludeKeywords` from `config/profile.json`.
- **Playwright Browser Auto-Fill** — opens LinkedIn Easy Apply or external ATS pages in a persistent local Chrome profile (`local_storage_records/browser_profile/`), uploads your CV PDF, fills your factual profile + written answers, and **pauses cleanly** at CAPTCHAs, login walls, or unanswered custom questions (never bypasses anti-bot gates).
- **Add Any Job Manually** — paste any role directly from the dashboard regardless of industry or portal.
- **Portfolio Website Build Guide (No Chatbot, Original Design)** — see [`PORTFOLIO_BUILD_GUIDE.md`](./PORTFOLIO_BUILD_GUIDE.md) and [`config/portfolio.template.json`](./config/portfolio.template.json) for step-by-step instructions and an AI prompt to build a completely different light-editorial portfolio website with zero chatbot.

## Privacy Notes
- All data stays 100% local in `local_storage_records/` and `.env.local`.
- Never share `.env.local`, `local_storage_records/browser_profile/`, or your populated `job_applications.json`.
