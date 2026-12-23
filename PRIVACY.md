# Privacy Policy (Local-First)

**Effective Date:** December 24, 2026  
**Software:** Local JobAgent (`https://github.com/sdhbyf2/local-jobagent`)

## 1. Zero Author Data Collection
The author(s) and maintainer(s) of **Local JobAgent** (`@sdhbyf2`) operate **no central backend, no cloud database, no analytics, no telemetry, no advertising trackers, and no cookies**.  
We **do not** collect, receive, view, store, sell, or share any of your personal data, CVs, job applications, emails, calendar events, browser sessions, or API keys.

## 2. What Data Stays Strictly on Your Device
All personal data is stored locally inside folders excluded from git by `.gitignore`:
- `config/profile.json` — your contact details, links, licences, availability, preferences, and written answers;
- `config/ai-preferences.json` — non-secret AI fallback order and model selections;
- `.env.local` — your local port, email App Passwords, optional API keys, and OAuth tokens;
- `cv/` — your master CV PDF(s);
- `local_storage_records/` — your tracker JSON, tailored PDF CVs, sent email log, persistent Playwright browser cookies (`browser_profile/`), and private `.ics` feed token (`calendar_feed_token.txt`).

## 3. Optional Third-Party Connections You Control
Data leaves your device **only** when you explicitly configure and trigger a connection to a third-party service. Those providers process data under **their own** privacy policies and terms — not ours:

| Optional Feature | Data Sent | Recipient |
| --- | --- | --- |
| **Job Discovery** (`Run Discovery`) | Search keywords & city/location | Reed, NHS Jobs, Adzuna, Remotive, Arbeitnow, Himalayas, configured Greenhouse/Ashby/Lever boards, or your custom RSS URLs |
| **Email Sync** (`IMAP`) | Your IMAP login & search queries | Your configured email provider (Gmail, Outlook, Yahoo, iCloud, Fastmail, etc.) |
| **Email Apply** (`SMTP`) | Recipient address, subject, cover letter, and CV PDF | Your configured SMTP provider and the recipient you choose |
| **AI Drafting / Live Models** | Job excerpt & profile fields needed for the draft (never API keys sent to the browser) | Only the provider(s) you configure (local **Ollama** stays 100% offline; cloud providers like **Google AI Studio free tier** may use prompts to improve their products — check each provider's policy) |
| **Calendar Sync** | Event title, date/time, location, notes, and job link | Google Calendar or your configured CalDAV server |
| **Playwright Autofill** | Form fields & CV PDF on pages you open | The job portal/ATS website you chose to apply on |
| **Chrome Extension (`extension/`)** | Active tab URL, title, highlighted text, and `mailto:` email | **Only** your local server at `http://127.0.0.1:4456/api/add-job` |

## 4. Data Controller Role (GDPR / UK GDPR / CCPA)
Because you run this Software on your own hardware and control what data is stored and sent, **you** act as the sole **data controller** for any personal information processed in your local instance (including any third-party email addresses or recruiter contacts you store). Ensure your usage complies with applicable privacy laws in your jurisdiction.

## 5. Data Retention, Backups & Deletion
- You retain full control over how long local files remain on your machine.
- To delete all data stored by the Software, simply stop the server and delete the local repository folder (and remove any synced calendar events or revoked App Passwords / OAuth tokens directly inside your third-party accounts).
- Note: `.env.local` and `browser_profile/` contain sensitive credentials — never upload, commit, or share them.

## 6. Children's Privacy
This Software is not intended for use by individuals under the minimum legal working/digital-consent age in their jurisdiction.

## 7. Sensitive Information Warning
Avoid entering unnecessary sensitive personal data (such as government ID numbers, passport scans, bank details, or medical records) into `config/profile.json`, job notes, or any cloud AI prompt.

## 8. Contact & Security Reports
See [`SECURITY.md`](./SECURITY.md) for reporting vulnerabilities and [`TERMS_AND_DISCLAIMER.md`](./TERMS_AND_DISCLAIMER.md) for full liability disclaimers.
