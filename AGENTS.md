# AGENTS.md — Instructions for AI Coding Agents

You are helping a user customize and operate **Job Copilot Starter**, a local-first, role-agnostic job application tracker, Gmail IMAP outcome sync tool, and Playwright browser autofill workspace.

## Project Map
- `config/profile.json` — User's personal profile, links, CV path, target roles, `searchKeywords`, `excludeKeywords`, `salaryExpectation`, `noticePeriod`, work authorization, and first-person `answers`.
- `config/portfolio.template.json` — Blank JSON schema for building a separate, no-chatbot, light-editorial portfolio site (see `PORTFOLIO_BUILD_GUIDE.md`).
- `cv/` — User's master CV PDF (ignored by git).
- `.env.local` — User's local port and optional Gmail App Password credentials (ignored by git).
- `scripts/copilot-helpers.mjs` — Shared config loaders, paths, tracker/sent-log IO, `APPLIED_STATUSES`, and `pickAnswerForQuestion()`.
- `scripts/server.mjs` — Zero-dependency HTTP server & responsive single-page dashboard (`http://127.0.0.1:4456`).
- `scripts/discover.mjs` — LinkedIn guest job search importer driven by `config/profile.json`.
- `scripts/gmail-sync.mjs` — Zero-dependency TLS IMAP scanner classifying replies into `Awaiting Response`, `Interview`, `Assessment`, `Offer`, `Interview Lost`, `Not Selected`, and `Email Bounced`.
- `scripts/playwright-apply.mjs` — Persistent Chrome Playwright autofiller (`local_storage_records/browser_profile/`) that uploads the CV, fills factual fields + written answers, and pauses cleanly at CAPTCHAs/logins.
- `local_storage_records/` — Local JSON state & browser cookies (ignored by git).

## Non-Negotiable Safety & Privacy Rules
1. **Never read, print, commit, or push** `.env`, `.env.local`, API keys, App Passwords, `local_storage_records/browser_profile/`, populated `job_applications.json`, or files inside `cv/`.
2. **Never bypass or solve CAPTCHAs**, anti-bot challenges, or login walls. Always pause and ask the user to complete them manually in the visible Chrome window.
3. **Never fabricate candidate facts.** Only fill form answers from `config/profile.json` or facts the user explicitly confirms (years of experience, visa/work authorization, salary, notice period, degree, past projects).
4. **Ask before submitting irreversible actions** (sending emails to real recruiters or finalizing a job application) unless the user explicitly instructed you to submit after verifying required fields.
5. **Keep changes minimal and verified.** After editing any `.mjs` file, run `node --check <file>` and test affected endpoints/UI before finishing.

## Common User Requests & Where to Edit
- **Personalize for a new profession / role:** Update `config/profile.json` (`preferences.searchKeywords`, `excludeKeywords`, `targetRoles`, `answers`). Do not hardcode role names inside `scripts/`.
- **Add a new job board / API source:** Add a fetcher function in `scripts/discover.mjs` that normalizes into the existing tracker schema (`id`, `company`, `title`, `location`, `portal`, `status`, `applyUrl`, `postedAt`, `createdAt`, `matchScore`).
- **Support a non-Gmail IMAP inbox (Outlook, Yahoo, etc.):** Update the host/port in `scripts/gmail-sync.mjs` (read from env vars if the user prefers configurability).
- **Add Playwright selectors for a specific ATS (Greenhouse, Ashby, Lever, Workday, etc.):** Extend `fieldMap` / apply-button selectors in `scripts/playwright-apply.mjs`, keeping CAPTCHA & login checks intact.
- **Customize dashboard UI / statuses / columns:** Edit `renderAppHtml()` in `scripts/server.mjs` and keep `APPLIED_STATUSES` in `scripts/copilot-helpers.mjs` in sync. Preserve mobile responsiveness (`<= 860px` card layout).
- **Build the user's portfolio website:** Follow `PORTFOLIO_BUILD_GUIDE.md` in a **separate folder** (static light-editorial design, **no chatbot**, no backend).
- **Mobile access or free AI / Ollama fallback:** Follow `MOBILE_AND_FREE_AI_GUIDE.md`. Keep `HOST=127.0.0.1` as default (only opt into `HOST=0.0.0.0` on trusted Wi-Fi or Tailscale), and if adding optional LLM calls, always fall back gracefully on HTTP `429` / quota errors to static `config/profile.json` answers without breaking the tracker.

## Verification Commands
```bash
node --check scripts/copilot-helpers.mjs
node --check scripts/discover.mjs
node --check scripts/gmail-sync.mjs
node --check scripts/playwright-apply.mjs
node --check scripts/server.mjs
npm run sync-emails:dry   # Safe Gmail test (read-only)
npm start                 # Starts dashboard at http://127.0.0.1:4456
```
