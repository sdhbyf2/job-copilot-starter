# AGENTS.md — Instructions for AI Coding Agents

You are helping a user customize and operate **Local JobAgent**, a local-first, role-agnostic (white-collar, blue-collar, trades, entry-level, and remote) job application tracker, multi-board discovery engine, CV/cover-letter tailor, SMTP email applier, IMAP outcome sync tool, and Playwright browser autofill workspace.

## Project Map
- `config/profile.json` — User's personal profile, links, CV path, target roles, `searchKeywords`, `excludeKeywords`, `searchLocation`, `salaryExpectation`, `noticePeriod`, `availability`, `certifications`, `workAuthorizationNote`, optional `atsBoards` and `rssFeeds`, and first-person `answers`.
- `config/ats-boards.example.json` — Optional public Greenhouse, Ashby, and Lever board examples (no login required).
- `config/ai-preferences.json` — Non-secret AI routing preferences written by the Settings UI (`order`, `taskTiers`, `models`; ignored by git). Never store API keys here.
- `config/portfolio.template.json` — Blank JSON schema for building a separate, no-chatbot, light-editorial portfolio site (see `PORTFOLIO_BUILD_GUIDE.md`).
- `cv/` — User's master CV PDF (ignored by git).
- `.env.local` — User's local port, IMAP/SMTP App Password, optional Discovery API keys (`ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, `ADZUNA_COUNTRY`, `REED_API_KEY`, `CUSTOM_RSS_FEEDS`, `ENABLE_UK_FEEDS`), and optional AI provider API keys (ignored by git).
- `scripts/copilot-helpers.mjs` — Shared config loaders, paths, tracker/sent-log IO, `APPLIED_STATUSES` (including `Closed / On Hold`), `daysSince()`, `getPreferredCvPath()`, `buildCalendarEventsIcs()` (RFC 5545 `.ics` export for Google/Apple/Outlook Calendar), and `pickAnswerForQuestion()` (matches licences/CSCS/DBS, shifts/availability, right-to-work, pay rate, stakeholder, achievement, motivation).
- `scripts/server.mjs` — Zero-dependency HTTP server & responsive 6-tab SPA dashboard (`http://127.0.0.1:4456`): Applied Roles, Ready Queue, Insights, Add Job, My Profile, Settings. Includes view-first Profile & AI Routing cards, Save Job bookmarklet, IMAP presets, `Test IMAP Connection`, `Refresh Models`, `Test AI Routing`, deprecation warnings + 1-click swap, and modal provider failover banners.
- `scripts/discover.mjs` — Multi-board discovery driven by `config/profile.json` with round-robin balancing across sources: **Reed UK** (zero-key public search or `REED_API_KEY`), **NHS Jobs UK** (care, healthcare, porters, cleaners, catering, maintenance, drivers, admin), **Adzuna API** (global, free tier), **Custom RSS / Atom** (Google Alerts, councils, supermarkets), **Remotive**, **Arbeitnow**, **Himalayas**, and user-configured **Greenhouse / Ashby / Lever** boards.
- `scripts/tailor.mjs` — Offline keyword match scoring, `$0` deterministic cover letter / follow-up / Interview Prep & Q&A, Playwright **Tailored PDF CV** generator, anti-hallucination numeric guardrail (`sanitizeTailoredJson()`), and universal 6-provider AI router (`ollama`, `openai`, `anthropic`, `openrouter`, `groq`, `gemini`) with `AI_PROVIDER_ORDER`, `fast`/`strong` per-task model tiers, live `/models` discovery (`fetchAvailableModels()`), deprecation detection (`DEPRECATED_MODELS`), `401`/`403`/`404`/`429` cooldown cache, and `testAiRouting()`.
- `scripts/email-apply.mjs` — Zero-dependency TLS SMTP sender with multipart MIME PDF attachment and daily cap.
- `scripts/gmail-sync.mjs` — Zero-dependency TLS IMAP scanner (Gmail, Outlook, Yahoo, iCloud, Fastmail, custom) classifying replies across 20+ ATS/boards (including LinkedIn HTML tracking tokens, Indeed, Reed, NHS Jobs, Trac, EN/DE/FR/ES/NL/PT) into `Awaiting Response`, `Interview`, `Assessment`, `Offer`, `Interview Lost`, `Not Selected`, `Closed / On Hold`, and `Email Bounced`.
- `scripts/calendar-sync.mjs` — Zero-dependency Calendar Sync supporting **Google Calendar REST API** (`OAuth2` refresh token, `--google-auth` / `--google-exchange`), **CalDAV** (iCloud/Fastmail/Nextcloud App Password), and a timing-safe token-protected live **`.ics` feed** (`/api/calendar-feed.ics`). See `CALENDAR_SYNC_GUIDE.md`.
- `scripts/playwright-apply.mjs` — Persistent Chrome Playwright autofiller (`local_storage_records/browser_profile/`) that uploads the CV (optional when a role has no file input), fills factual fields + written answers, and pauses cleanly at CAPTCHAs/logins.
- `scripts/doctor.mjs` — Read-only preflight check (`npm run doctor`) verifying Node, profile placeholders, CV path, `.env.local` booleans, Discovery sources, AI deprecation warnings, server binding, Playwright, and storage permissions without ever printing secrets.
- `CLAUDE.md`, `.github/copilot-instructions.md`, `.cursor/rules/local-jobagent.mdc` — Auto-discovery pointers directing Claude Code, GitHub Copilot, and Cursor to this file.
- `SECURITY.md`, `TERMS_AND_DISCLAIMER.md`, `PRIVACY.md` — Local-first security model, broad "AS IS" legal disclaimer, zero-collection privacy policy, and vulnerability reporting.
- `tests/starter.test.mjs` — Node built-in test suite (`npm test`).
- `extension/` — Lightweight Manifest V3 Chrome extension (`Save Job` popup clipping title, URL, selected JD, and `mailto:` email strictly to `127.0.0.1:4456/api/add-job`).
- `Dockerfile`, `docker-compose.yml`, `.dockerignore` — Lightweight `node:22-alpine` container for self-hosting (dashboard, discovery, drafts, SMTP/IMAP, AI routing; skips browser binary download).
- `local_storage_records/` — Local JSON state, tailored PDFs, & browser cookies (ignored by git).

## Non-Negotiable Safety & Privacy Rules
1. **Never read, print, commit, or push** `.env`, `.env.local`, API keys, App Passwords, `config/ai-preferences.json`, `local_storage_records/browser_profile/`, populated `job_applications.json`, tailored PDFs, or files inside `cv/`.
2. **Never bypass or solve CAPTCHAs**, anti-bot challenges, or login walls. Always pause and ask the user to complete them manually in the visible Chrome window.
3. **Never fabricate candidate facts.** Only fill form answers, CVs, and cover letters from `config/profile.json` or facts the user explicitly confirms (years of experience, licences/CSCS/DBS, shift availability, visa/work authorization, salary/hourly pay, notice period, degree, past projects). Keep `sanitizeTailoredJson()` intact so AI cannot invent numbers/metrics.
4. **Never leak placeholder strings** (`your-handle`, `Write a ...`, `Describe ...`, `example.com`) into generated drafts or submitted applications.
5. **Ask before submitting irreversible actions** (sending emails to real recruiters or finalizing a job application) unless the user explicitly instructed you to submit after verifying required fields.
6. **Keep secret keys strictly server-side.** Browser endpoints may return key presence booleans and model IDs, never raw tokens or App Passwords.
7. **Keep changes minimal and verified.** After editing any `.mjs` file, run `npm test`, `node --check <file>`, and verify rendered inline JS + affected UI before finishing.

## Role-Category Setup Guide (All Job Types)
Never hardcode role names in `scripts/` — configure `config/profile.json` and sources based on the user's category:

| Job Category | Best Discovery Sources | Key `config/profile.json` Fields to Ask For |
| --- | --- | --- |
| **Tech, Product, Data & Design** | Remotive, Himalayas, Arbeitnow, Reed, Adzuna, `atsBoards` (Greenhouse/Ashby/Lever) | `links.github`, `links.portfolio`, `searchKeywords`, `workAuthorizationNote` |
| **Corporate, Finance, HR, Legal & Admin** | Reed UK, Adzuna, `atsBoards`, Arbeitnow | `certifications` (ACCA/CIPD/Solicitor), `salaryExpectation`, `noticePeriod` |
| **Sales, Marketing & Customer Success** | Reed UK, Adzuna, Remotive, Himalayas, `atsBoards` | `recentProjectOrAchievement`, `stakeholderExample`, `links.linkedin` |
| **Warehouse, Logistics & Manufacturing** | Reed UK, Adzuna, Custom RSS, Add Job / Extension | `certifications` (Forklift/Counterbalance/Reach), `availability` (shifts/nights), `noticePeriod` |
| **Driving, Delivery & Transport** | Reed UK, Adzuna, NHS Jobs (patient transport), Custom RSS | `certifications` (Full licence/HGV/CPC/ADR), `availability`, `city`/`postcode` |
| **Skilled Trades & Construction** | Reed UK, Adzuna, NHS Jobs (maintenance/estates), Custom RSS | `certifications` (CSCS/Gas Safe/NICEIC/CPCS/IPAF), `city`, `availability` |
| **Retail, Hospitality, Barista & Food** | Reed UK, Adzuna, NHS Jobs (catering), Extension / Add Job | `certifications` (Food Hygiene/Alcohol licence), `availability` (weekends/part-time), `salaryExpectation` (hourly) |
| **Cleaning, Facilities & Security** | Reed UK, NHS Jobs (domestic/porter), Adzuna, Custom RSS | `certifications` (SIA/DBS/First Aid/COSHH), `availability` (shifts), `city` |
| **Healthcare, Clinical & Care** | NHS Jobs UK, Reed UK, Adzuna, Custom RSS | `certifications` (NMC/GMC/HCPC/DBS/Care Cert), `availability`, `workAuthorizationNote` |
| **Education, Childcare & Social Work** | Reed UK, Adzuna, Custom RSS (council/school feeds) | `certifications` (QTS/PGCE/DBS/NVQ), `availability`, `city` |
| **Public Sector, Council & Charity** | NHS Jobs UK, Reed UK, Adzuna, Custom RSS (council/charity feeds) | `answers` (structured competency examples), `workAuthorizationNote`, `noticePeriod` |
| **Students, Interns, Grads & Apprentices** | Reed UK, Adzuna, `atsBoards`, Custom RSS | **Remove `"Intern"` from `excludeKeywords`** if seeking internships; set `availability` & `education` |
| **Freelance, Contract & Gig** | Remotive, Himalayas, Reed UK, Adzuna, Extension / Add Job | `salaryExpectation` (day/hourly rate), `noticePeriod` (`Immediate`), `links.portfolio` |

## Common User Requests & Where to Edit
- **Personalize for a new profession (white-collar, blue-collar, trades, service, care):** Update `config/profile.json` (`searchKeywords`, `excludeKeywords`, `searchLocation`, `certifications`, `availability`, `workAuthorizationNote`, `targetRoles`, `answers`). Do not hardcode role names inside `scripts/`.
- **Add a new job board / API / RSS source:** Add a parser/fetcher in `scripts/discover.mjs` normalizing into (`id`, `company`, `title`, `location`, `portal`, `status`, `applyUrl`, `postedAt`, `createdAt`, `matchScore`, `description`).
- **Update deprecated AI model IDs:** Update `PROVIDER_MODEL_CATALOG`, `DEPRECATED_MODELS`, and `CATALOG_VERIFIED_DATE` in `scripts/tailor.mjs`, mirror defaults in `.env.example`, and update tests in `tests/starter.test.mjs`. Users can also run **Settings → Refresh Models** to pull live `/models` directly from their API key.
- **Support a non-Gmail IMAP/SMTP inbox (Outlook, Yahoo, iCloud, Fastmail):** Configure `IMAP_HOST`, `IMAP_PORT`, `SMTP_HOST`, `SMTP_PORT` in `.env.local` (presets are built into Settings).
- **Add Playwright selectors for a specific ATS or job board:** Extend `fieldMap` / apply-button selectors in `scripts/playwright-apply.mjs`, keeping CAPTCHA & login checks intact.
- **Customize dashboard UI / statuses / columns:** Edit `renderAppHtml()` in `scripts/server.mjs` and keep `APPLIED_STATUSES` in `scripts/copilot-helpers.mjs` in sync. Preserve mobile responsiveness (`<= 860px` card layout, `0` horizontal overflow).
- **Build the user's portfolio website:** Follow `PORTFOLIO_BUILD_GUIDE.md` in a **separate folder** (static light-editorial design, **no chatbot**, no backend).
- **Mobile access or free AI / Ollama fallback:** Follow `MOBILE_AND_FREE_AI_GUIDE.md`. Keep `HOST=127.0.0.1` as default (only opt into `HOST=0.0.0.0` on trusted Wi-Fi or Tailscale), and preserve `$0` offline fallback on HTTP `429` / `404` / timeout.

## Verification Commands
```bash
npm run doctor
npm test
node --check scripts/copilot-helpers.mjs
node --check scripts/doctor.mjs
node --check scripts/discover.mjs
node --check scripts/tailor.mjs
node --check scripts/email-apply.mjs
node --check scripts/gmail-sync.mjs
node --check scripts/calendar-sync.mjs
node --check scripts/playwright-apply.mjs
node --check scripts/server.mjs
npm run sync-emails:dry   # Safe IMAP test (read-only)
npm start                 # Starts dashboard at http://127.0.0.1:4456
```
