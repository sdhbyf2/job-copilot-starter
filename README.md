# Local JobAgent

[![CI](https://github.com/sdhbyf2/local-jobagent/actions/workflows/ci.yml/badge.svg)](https://github.com/sdhbyf2/local-jobagent/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-c9b58d.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933.svg?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Local-First](https://img.shields.io/badge/Local--First-\$0%20Cost-22c55e.svg)](#why-use-this)
[![Playwright](https://img.shields.io/badge/Autofill-Playwright-45ba4b.svg?logo=playwright&logoColor=white)](https://playwright.dev/)

**The \$0, local-first job tracker that auto-fills applications with Playwright, drafts tailored cover letters, sends direct CV emails via SMTP, and automatically detects LinkedIn/Gmail rejections, bounces, and interviews.**

Works for **any profession** (operations, finance, healthcare, design, marketing, engineering, sales, education, and more). No Docker. No cloud database. No mandatory paid AI subscription. **Everything stays on your machine.**

![Local JobAgent — Live Walkthrough (fictional sample data)](./docs/demo.gif)

*(Animated v1.3.2 walkthrough shown with fictional sample data — Applied Roles, Ready Queue, HTTP 404 failover modal, Insights, live `/models` discovery, and deprecation warnings. Static previews: [Desktop](./docs/preview-desktop.png) · [Mobile](./docs/preview-mobile.png).)*

---

## Why Use This?

| Feature | Spreadsheets | SaaS Trackers | Local JobAgent |
| --- | :---: | :---: | :---: |
| Runs 100% locally (your data stays private) | Yes | No | **Yes** |
| Automatic Gmail/LinkedIn IMAP sync (rejections, interviews, bounces) | No | Paid | **Yes (zero dependencies)** |
| Playwright browser autofill + CV upload | No | Limited | **Yes (pauses at CAPTCHAs)** |
| Direct SMTP email apply with CV PDF attachment | No | No | **Yes (zero dependencies)** |
| Multi-board discovery (Reed UK, NHS Jobs, Adzuna, RSS, Remotive, Arbeitnow, Himalayas + ATS) | No | Paid | **Yes (white-collar, blue-collar, trades & care)** |
| Keyword match score + cover letter drafts (`$0` offline or any AI) | No | Paid | **Yes (Ollama / OpenAI / Claude / OpenRouter / Groq / Gemini)** |
| Deprecation-proof AI routing (`fast`/`strong` tiers, live `/models`, warnings) | No | No | **Yes (1-click swap, `404`/`429` cooldown, `Test AI Routing`)** |
| Per-job tailored PDF CV generator (Playwright + anti-hallucination guard) | No | Paid | **Yes (local, zero extra deps)** |
| Screening Q&amp;A + Interview Prep per role (offline or AI) | No | Paid | **Yes** |
| Follow-up reminders (`7d`/`14d`) + 1-click follow-up draft | No | Paid | **Yes** |
| Response-rate **Insights** (by portal & keyword) + `Closed / On Hold` | No | Paid | **Yes** |
| 1-click **Save Job** Chrome extension (MV3) + bookmarklet + IMAP presets | No | Paid | **Yes (localhost-only, zero tracking)** |
| Self-hosted **Docker** (`docker compose up`) or plain `npm start` | — | No | **Yes (`node:22-alpine`, ~0 extra setup)** |
| Read-only **Settings** tab + 1-click **Test IMAP Connection** | No | — | **Yes** |
| Works for any profession via `config/profile.json` | Manual | Yes | **Yes** |
| Responsive full-width table + mobile card layout | Poor | Varies | **Yes** |
| Automated unit tests + GitHub Actions CI + MIT license | — | No | **Yes** |

---

## Mobile Preview

<p align="center">
  <img src="./docs/preview-mobile.png" width="320" alt="Local JobAgent — Mobile Card Layout" />
</p>

---

## Prerequisites

- **Node.js 20+** — download the LTS installer from https://nodejs.org/
  Verify in your terminal:
  ```bash
  node -v
  ```
- **Google Chrome** (recommended) — or install Chromium with `npx playwright install chromium` after Step 2.
- *(Optional)* A **Gmail account** with 2-Step Verification enabled if you want automatic outcome syncing.

---

## Step-by-Step Setup (Local Server or IDE)

### Step 1: Download or Clone
- **Option A — Download ZIP (no Git needed):**
  Click the green **Code** button on GitHub → **Download ZIP** → extract the zip to a folder (e.g., `Documents/local-jobagent`).
- **Option B — Clone with Git:**
  ```bash
  git clone https://github.com/sdhbyf2/local-jobagent.git
  cd local-jobagent
  ```

### Step 2: Open in Your IDE & Install Dependencies
- Open the extracted folder in **VS Code**, **Cursor**, **Windsurf**, **WebStorm**, or any IDE (`File → Open Folder…`).
- Open the IDE's **Integrated Terminal** (`Terminal → New Terminal` or `` Ctrl+` `` / `` Cmd+` ``).
- Install packages:
  ```bash
  npm install
  ```
- *(Only needed if Google Chrome is NOT installed on your computer:)*
  ```bash
  npx playwright install chromium
  ```

### Step 3: Add Your Master CV & Edit Your Profile
1. Put your CV PDF inside the `cv/` folder (for example: `cv/Alex_Rivera_CV.pdf`).
2. Open [`config/profile.json`](./config/profile.json) in your IDE and replace the placeholders with your own details:
   - `fullName`, `firstName`, `lastName`, `email`, `phone`, `location`, `city`, `postcode`, `country`
   - `links.linkedin`, `links.portfolio`, `links.github`
   - `cv.masterFile`: `"cv/Alex_Rivera_CV.pdf"` and `cv.uploadFilename`: `"Alex_Rivera_CV.pdf"`
   - `preferences.searchKeywords`: e.g. `["Operations Manager", "Project Coordinator"]` *(any field/role)*
   - `preferences.searchLocation`: e.g. `"United Kingdom"`, `"United States"`, `"Remote"`
   - `preferences.excludeKeywords`: words to skip, e.g. `["Intern", "Unpaid"]`
   - `answers`: your own first-person `summary`, `motivation`, `recentProjectOrAchievement`, and `stakeholderExample` (used to pre-fill open-ended text boxes)

*(You can also edit most of these later inside the dashboard's **My Profile** tab.)*

### Step 4: (Optional) Connect Your Gmail Account
Connecting Gmail lets the dashboard scan your inbox for **interviews, assessments, offers, rejections, and bounced emails** automatically.

1. Copy `.env.example` to `.env.local`:
   - **Windows PowerShell:** `Copy-Item .env.example .env.local`
   - **macOS / Linux / Git Bash:** `cp .env.example .env.local`
2. Turn on **2-Step Verification** in your Google Account: https://myaccount.google.com/security
3. Create a **Google App Password**:
   - Search **App passwords** in Google Account settings (or visit https://myaccount.google.com/apppasswords)
   - Name it `Job Copilot` → click **Create**
   - Copy the **16-character password** (remove spaces so it looks like `abcdabcdabcdabcd`)
4. Open `.env.local` in your IDE and fill in:
   ```env
   JOB_COPILOT_PORT=4456
   GMAIL_USER=your.email@gmail.com
   GMAIL_APP_PASSWORD=abcdabcdabcdabcd
   ```
   > **Important:** Use a **Google App Password**, never your normal Gmail password. Never share `.env.local` or upload it to GitHub (it is already in `.gitignore`).
5. Test the connection safely with a dry run (does **not** modify your tracker):
   ```bash
   npm run sync-emails:dry
   ```

*(Using Outlook, Yahoo, or another IMAP provider? Set `IMAP_HOST` and `IMAP_PORT` in `.env.local` — e.g. `outlook.office365.com` / `993` — and optionally set `GMAIL_SYNC_SINCE=1-Jan-2026` to override the default 90-day lookback.)*

### Step 5: Start the Local Server
In your IDE terminal, run:
```bash
npm start
```
You should see:
```text
Local JobAgent running at http://127.0.0.1:4456
```
Open **http://127.0.0.1:4456** in your browser. Leave the terminal running while you use the dashboard; press `Ctrl+C` in the terminal to stop the server.

---

## How to Use the Dashboard

| Tab | What You Do There |
| --- | --- |
| **Applied Roles** | Click KPI cards or filter pills (`Follow-Up Due`, `Awaiting Response`, `Interview`, `Assessment`, `Offer`, `Interview Lost`, `Not Selected`, `Closed / On Hold`, `Email Bounced`), draft follow-ups (`7d`/`14d`), export **Calendar (`.ics`)** reminders (Google / Apple / Outlook), change any status inline, click **More ▾** to view email evidence & save reasons, click **Sync Gmail Outcomes**, or **Export CSV**. |
| **Ready Queue** | Click **Run Discovery** to pull matching roles across **Reed UK, NHS Jobs UK, Adzuna, Custom RSS, Remotive, Arbeitnow, Himalayas, and Greenhouse/Ashby/Lever**. Click **Cover Letter & Email** (draft, **Tailored PDF CV**, **Prep & Q&A**, direct SMTP apply), **Auto-Fill in Chrome** (Playwright), or **Mark Applied**. |
| **Insights** | View response rates and interview conversion by job board/portal and top matched keywords (`Closed / On Hold` separated from personal rejections). |
| **Add Job** | Manually add **any** job — white-collar, blue-collar, trades, warehouse, driving, retail, hospitality, or care — with optional **Contact Email** and **Job Description** for real keyword scoring, cover letters, and tailored PDF CVs. |
| **My Profile** | View-first summary → **Edit Profile** for contact info, **Licences / Certifications** (`CSCS`, Forklift, Driving, DBS, Food Hygiene, SIA, First Aid), **Shift / Availability**, **Right to Work**, search/exclude keywords, optional **Custom RSS / Atom Feeds**, and written answers. |
| **Settings** | Read-only `.env.local` status, **Test IMAP Connection**, IMAP/SMTP presets (Gmail/Outlook/Yahoo/iCloud/Fastmail), **Save Job** bookmarklet, and **AI Routing & Per-Task Model Selection** (`Edit AI Routing`, `Refresh Models`, `Test AI Routing`, deprecation warnings + 1-click swap). |

### Blue-Collar, Trades, Service & Local Jobs Quick Start
1. In **My Profile → Edit Profile**, set `Search Location` to your city (e.g. `Birmingham, UK`), enter role keywords (e.g. `forklift, warehouse, picking, packing, shifts`), and fill **Licences / Certifications** & **Shift / Availability**.
2. Click **Run Discovery** — **Reed UK** and **NHS Jobs UK** run immediately with **zero API keys** (add free `ADZUNA_APP_ID` / `ADZUNA_APP_KEY` for any country, or paste **Google Alerts RSS** URLs into **Custom RSS / Atom Feeds**).
3. For local ads (Indeed, Gumtree, shop windows), use **Add Job** (or the **Save Job** bookmarklet) and paste the description & contact email — scoring, drafts, tailored PDF CVs, direct email apply, and inbox sync all work cleanly.

### First-Time Login for LinkedIn / Job Portals
The first time you click **Auto-Fill in Chrome**, Playwright opens a dedicated local Chrome window whose session cookies are stored inside `local_storage_records/browser_profile/`. Sign in once to LinkedIn (or any job portal) inside that window — future runs stay signed in automatically.

---

## CLI Commands

| Command | Description |
| --- | --- |
| `npm start` | Start the local dashboard on `http://127.0.0.1:4456` |
| `npm run doctor` | Read-only preflight check (profile, CV, `.env.local` booleans, AI deprecation warnings, storage — never prints secrets) |
| `npm test` | Run the automated unit test suite (`18 / 18` checks) |
| `npm run discover` | Pull fresh local & remote jobs across Reed UK, NHS Jobs, Adzuna, RSS, Remotive, Arbeitnow, Himalayas & ATS boards |
| `npm run tailor` | Test offline/AI match scoring & cover letter drafting from the CLI |
| `npm run email-apply` | Send a direct SMTP application email with PDF CV attached |
| `npm run sync-emails` | Scan IMAP and update application outcome statuses |
| `npm run sync-emails:dry` | Preview IMAP matches without modifying your tracker |
| `npm run sync-calendar` | Sync Interviews, Assessments, Offers & Follow-Ups to Google Calendar / CalDAV |
| `npm run sync-calendar:dry` | Preview Calendar Sync changes without modifying your calendar |

---

## Troubleshooting

| Issue | Fix |
| --- | --- |
| `EADDRINUSE: address already in use 127.0.0.1:4456` | Either the server is already running, or another app uses `4456`. Change `JOB_COPILOT_PORT=4457` in `.env.local` and restart `npm start`. |
| `IMAP ... NO` / login error when syncing Gmail | Make sure 2-Step Verification is ON, you generated a **16-character App Password** (not your regular password), and pasted it with **no spaces**. |
| `Master CV not found` | Confirm your PDF is inside `cv/` and matches `cv.masterFile` in `config/profile.json` exactly. |
| `Could not launch Chrome/Chromium via Playwright` | Install Google Chrome or run `npx playwright install chromium` in the terminal. |
| `Run Discovery` returns 0 jobs | Check that `searchKeywords` in `config/profile.json` does not still say `"Replace with your field keywords"` and broaden `searchLocation` / `excludeKeywords`. |
| Form pauses at CAPTCHA or sign-in | By design — complete the CAPTCHA or sign in manually inside the open Chrome tab, click Submit, then update the status in the dashboard. |

---

## Chrome Extension (Manifest V3) & Docker (Optional)
- **Chrome Extension ([`extension/`](./extension/README.md)):** Open `chrome://extensions/` → enable **Developer mode** → **Load unpacked** → select `extension/`. Clips role title, URL, highlighted job description, and any `mailto:` contact email straight to `http://127.0.0.1:4456/api/add-job`. Zero tracking, zero external permissions.
- **Docker (`docker-compose.yml`):** Run `docker compose up -d --build` for a lightweight self-hosted container (dashboard, multi-board Discovery, Cover Letter/Prep drafts, SMTP Apply, IMAP Sync, and live AI Routing). Binds to `127.0.0.1:4456` by default; for Playwright Chrome autofill & Tailored PDF CV rendering, run `npm start` directly on your machine.

## Build Your Own Portfolio Website (No Chatbot)
Want a matching personal portfolio site with a **completely different light-first editorial design** (zero chatbot, zero backend, free hosting on Vercel/Netlify/GitHub Pages)? See:
- [`PORTFOLIO_BUILD_GUIDE.md`](./PORTFOLIO_BUILD_GUIDE.md) — step-by-step instructions + ready-to-paste AI prompt
- [`config/portfolio.template.json`](./config/portfolio.template.json) — blank JSON schema for any profession

## Let an AI Agent Customize This Repo for You
Want an AI coding agent (**Antigravity**, **Cursor**, **Claude Code**, **Codex**, **Windsurf**, or **VS Code Copilot**) to adapt this repo to your field, add job boards, or extend Playwright autofill?
- [`AGENTS.md`](./AGENTS.md) — repo map, safety/privacy rules, and edit guide (auto-loaded via `CLAUDE.md`, `.github/copilot-instructions.md`, and `.cursor/rules/local-jobagent.mdc`)
- [`AGENT_SETUP_GUIDE.md`](./AGENT_SETUP_GUIDE.md) — ready-to-paste prompts for initial setup, new job boards, ATS support, Gmail/IMAP tweaks, and building your portfolio
- [`SECURITY.md`](./SECURITY.md) — local-first security model, binding rules, and vulnerability reporting

## Free API Keys, Non-Gmail IMAP, Calendar (`.ics`) & Mobile Access
Want step-by-step setup for:
- **Free AI keys** (Ollama, Groq, Gemini, OpenRouter) & **paid keys** (OpenAI, Anthropic) with live `/models` discovery
- **Free job-board API keys** (`Adzuna` global, `Reed UK`, and **Google Alerts RSS**)
- **Non-Gmail IMAP/SMTP App Passwords** (Outlook, Yahoo, iCloud, Fastmail)
- **Calendar reminders (`.ics`)** for Google Calendar, Apple Calendar & Outlook (zero OAuth!)
- **Calendar sync** (Google Calendar API, CalDAV for iCloud/Fastmail/Nextcloud, and live `.ics` feed) → see [`CALENDAR_SYNC_GUIDE.md`](./CALENDAR_SYNC_GUIDE.md)
- **Mobile access** (home Wi-Fi `HOST=0.0.0.0`, Tailscale, or Android Termux)

See [`MOBILE_AND_FREE_AI_GUIDE.md`](./MOBILE_AND_FREE_AI_GUIDE.md) — full step-by-step guide, fallback workflow, and security checklist.

---

## Privacy, Terms, Legal Disclaimer & Safety
- All personal data lives strictly in `.env.local`, `config/ai-preferences.json`, `cv/`, and `local_storage_records/` — all ignored by `.gitignore`.
- Never commit `.env.local`, `config/ai-preferences.json`, `local_storage_records/browser_profile/`, or populated `job_applications.json`.
- Playwright autofill never solves or bypasses CAPTCHAs or login gates.
- **Provided "AS IS" with no warranty or liability.** Review every generated CV, cover letter, answer, recipient, and Agency vs. Direct wording before sending. Full terms: [`TERMS_AND_DISCLAIMER.md`](./TERMS_AND_DISCLAIMER.md) · [`PRIVACY.md`](./PRIVACY.md) · [`SECURITY.md`](./SECURITY.md) · [`LICENSE`](./LICENSE).

## Contributing & Support
If this tool helped organize your job search, please **star the repository** so others can find it, and feel free to open an issue or pull request for new job-board parsers, ATS selectors, or UI improvements.

## License
[MIT](./LICENSE)
