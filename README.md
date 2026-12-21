# Job Copilot Starter

[![License: MIT](https://img.shields.io/badge/License-MIT-c9b58d.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933.svg?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Local-First](https://img.shields.io/badge/Local--First-Zero%20API%20Keys-22c55e.svg)](#privacy--safety)
[![Playwright](https://img.shields.io/badge/Autofill-Playwright-45ba4b.svg?logo=playwright&logoColor=white)](https://playwright.dev/)

A **local-first, role-agnostic** job application tracker and copilot for **any profession** (operations, finance, healthcare, design, marketing, engineering, sales, education, and more).

No SaaS subscription. No cloud database. No AI API keys required. **Everything stays on your machine.**

![Job Copilot Starter — Desktop Applied Roles & Outcome Tracker](./docs/preview-desktop.png)

*(Shown with fictional sample data — zero personal data is bundled in this repository.)*

---

## Why Use This?

| Feature | Spreadsheets | SaaS Trackers | Job Copilot Starter |
| --- | :---: | :---: | :---: |
| Runs 100% locally (your data stays private) | Yes | No | **Yes** |
| Gmail IMAP auto-sync (rejections, interviews, bounces) | No | Paid | **Yes (zero dependencies)** |
| Playwright browser autofill + CV upload | No | Limited | **Yes (pauses at CAPTCHAs)** |
| Works for any profession via `config/profile.json` | Manual | Yes | **Yes** |
| Responsive desktop table + mobile card layout | Poor | Varies | **Yes** |
| Free & MIT licensed | — | No | **Yes** |

---

## Mobile Preview

<p align="center">
  <img src="./docs/preview-mobile.png" width="320" alt="Job Copilot Starter — Mobile Card Layout" />
</p>

---

## Features

- **Responsive Applied Roles & Outcome Tracker** — Paired columns (`Company · Role`, `Applied · Channel`, `Match`, `Status · Reason`, `Actions`) on desktop that collapse cleanly into cards on mobile. Includes clickable KPI cards, status filter pills, inline status dropdown, expandable email evidence drawer, editable reason/feedback notes, and CSV export.
- **Zero-Dependency Gmail IMAP Outcome Sync** (`npm run sync-emails` or **Sync Gmail Outcomes**) — Scans `[Gmail]/All Mail` via Node TLS sockets and classifies replies into:
  - `Awaiting Response`
  - `Interview`
  - `Assessment`
  - `Offer`
  - `Interview Lost`
  - `Not Selected`
  - `Email Bounced` *(so you know when to re-apply on the portal!)*
- **Role-Agnostic Job Discovery** (`npm run discover`) — Pulls fresh LinkedIn guest job listings matching your own `searchKeywords`, `searchLocation`, and `excludeKeywords` in `config/profile.json`.
- **Ethical Playwright Browser Auto-Fill** — Opens job pages in a persistent local Chrome profile (`local_storage_records/browser_profile/`), uploads your CV PDF, fills your factual profile and written answers, and **always pauses cleanly** at CAPTCHAs, login walls, or unanswered custom questions.
- **Original Portfolio Build Guide (No Chatbot)** — Includes [`PORTFOLIO_BUILD_GUIDE.md`](./PORTFOLIO_BUILD_GUIDE.md) and [`config/portfolio.template.json`](./config/portfolio.template.json) to build a fast, light-editorial personal portfolio site without any chatbot.

---

## Quick Start (5 Minutes)

### 1. Clone & Install
Requires **Node.js 20+**.
```bash
git clone https://github.com/sdhbyf2/job-copilot-starter.git
cd job-copilot-starter
npm install
```
*(Uses your existing Google Chrome by default. If Chrome is not installed, run `npx playwright install chromium`.)*

### 2. Add Your CV & Profile
1. Place your master CV PDF in `cv/` (e.g., `cv/Alex_Rivera_CV.pdf`).
2. Edit [`config/profile.json`](./config/profile.json) with your name, email, phone, location, LinkedIn/portfolio URLs, `cv.masterFile`, `searchKeywords`, `excludeKeywords`, and your own first-person `answers`.

### 3. (Optional) Connect Gmail for Outcome Sync
Copy `.env.example` to `.env.local` and fill in your credentials:
```bash
cp .env.example .env.local
```
```env
JOB_COPILOT_PORT=4456
GMAIL_USER=your.email@gmail.com
GMAIL_APP_PASSWORD=xxxx xxxx xxxx xxxx
```
> Use a **Google App Password** (Google Account → Security → 2-Step Verification → App passwords), never your main password.

### 4. Start the Dashboard
```bash
npm start
```
Open **http://127.0.0.1:4456** in your browser.

---

## CLI Commands

| Command | Description |
| --- | --- |
| `npm start` | Start the local dashboard on `http://127.0.0.1:4456` |
| `npm run discover` | Pull fresh LinkedIn listings matching `config/profile.json` |
| `npm run sync-emails` | Scan Gmail IMAP and update application outcome statuses |
| `npm run sync-emails:dry` | Preview Gmail matches without modifying your tracker |

---

## Privacy & Safety
- All personal data lives strictly in `.env.local`, `cv/`, and `local_storage_records/` — all ignored by `.gitignore`.
- Never commit `.env.local`, `local_storage_records/browser_profile/`, or populated `job_applications.json`.
- Playwright autofill never solves or bypasses CAPTCHAs or login gates.

## Contributing & Support
If this tool helped organize your job search, please **star the repository** so others can find it, and feel free to open an issue or pull request for new job-board parsers, ATS selectors, or UI improvements.

## License
[MIT](./LICENSE)
