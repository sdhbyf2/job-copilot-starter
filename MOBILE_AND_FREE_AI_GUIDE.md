# Running on Mobile & Using Free AI Plans (Zero Budget Guide)

Good news first: **Local JobAgent itself requires ZERO paid AI plans, ZERO API keys, and ZERO subscriptions.** Job discovery, the responsive Applied Roles tracker, Gmail IMAP outcome sync, CSV export, and Playwright autofill all work permanently for **$0**.

---

## Part 1: Running & Accessing on Mobile (Phone / Tablet)

### What works on mobile?
- ✅ Viewing & updating your **Applied Roles** (responsive card layout built for `390px+` screens)
- ✅ Filtering statuses, saving interview/rejection notes, exporting CSV, adding jobs manually
- ✅ Running **Discovery** and **Gmail Outcome Sync**
- ⚠️ **Playwright desktop Chrome autofill** still opens a visible Chrome browser window on a PC/laptop (not inside a mobile browser).

### Option A — Same Home Wi-Fi (Recommended, 1 Minute)
1. In `.env.local` on your computer, change:
   ```env
   HOST=0.0.0.0
   JOB_COPILOT_PORT=4456
   ```
2. Start the server on your computer:
   ```bash
   npm start
   ```
3. Find your computer's local IP address:
   - **Windows:** run `ipconfig` → look for `IPv4 Address` (e.g. `192.168.1.42`)
   - **macOS / Linux:** run `ifconfig` or `hostname -I`
4. On your phone (connected to the **same Wi-Fi**), open:
   `http://192.168.1.42:4456`
   *(If blocked, allow Node.js through your OS firewall on your **Private** home network.)*

> **Security Warning:** The dashboard has **no login password**. Only set `HOST=0.0.0.0` on trusted home Wi-Fi — **never** on public café/airport Wi-Fi and **never** port-forward `4456` to the public internet.

### Option B — Access From Anywhere Safely (Free)
Install **[Tailscale](https://tailscale.com/)** (free personal plan) on both your computer and phone. It creates a private encrypted address between your devices so you can open `http://<tailscale-ip>:4456` securely over 4G/5G without exposing the server publicly.

### Option C — Android Phone Only (Termux, No PC Needed)
You can run the tracker, discovery, and Gmail sync directly on Android using **Termux** (install from F-Droid):
```bash
pkg install nodejs-lts git
git clone https://github.com/sdhbyf2/local-jobagent.git
cd local-jobagent
npm install --omit=optional
npm start
```
Then open `http://127.0.0.1:4456` in Chrome on your phone. *(Skip Playwright Chrome autofill on Termux; use the tracker, manual Apply links, and Gmail outcome sync directly.)*

### Option D — Running an AI Coding Agent From Mobile
If you want to tweak code or config from your phone without a laptop open:
- **GitHub Codespaces** (free monthly allowance on GitHub) in your mobile browser + GitHub Copilot Free.
- **Remote IDE / chat apps** pointing at your forked GitHub repo (e.g., review/edit `config/profile.json` or paste prompts from `AGENT_SETUP_GUIDE.md` in a web AI chat and commit edits directly via GitHub's mobile app).

---

## Part 2: Using the Repo With NO Paid AI Plan

### 1. Core App = 100% Free Forever (No AI Needed)
Everything in `scripts/` uses plain Node.js and Playwright. You do **not** need OpenAI, Anthropic, or Gemini credits to run `npm start`, `npm run discover`, `npm run sync-emails`, or `Auto-Fill in Chrome`.

### 2. Free Ways to Customize Code & Build Your Portfolio
| Option | Cost | Limits | Best For |
| --- | --- | --- | --- |
| **GitHub Copilot Free** (in VS Code) | Free | Monthly completions & chat cap | Editing `config/profile.json`, adding job boards, small tweaks |
| **Google AI Studio (Gemini free tier)** | Free | Per-minute / daily rate limits | Generating tailored cover letters, portfolio code, ATS selectors |
| **OpenRouter (`:free` models)** / **Groq free tier** | Free | Daily/RPM rate limits | Backup cloud models if one hits its limit |
| **Ollama (local offline models)** | Free forever | **Zero API limits** (uses your RAM/GPU) | Unlimited private coding & writing — e.g. `ollama pull qwen2.5-coder:7b` or `llama3.2` with VS Code **Continue** / **Aider** |
| **Web Chat Free Tiers** (Gemini, ChatGPT, Claude) | Free | Rolling message cap | Copy-pasting files or prompts from `AGENT_SETUP_GUIDE.md` & `PORTFOLIO_BUILD_GUIDE.md` |

### 3. Universal AI Routing, Live Models & Free Setup (Built Into `scripts/tailor.mjs`)
Multi-provider AI enhancement is **already built in** — supporting **6 providers** (`ollama`, `openai`, `anthropic`, `openrouter`, `groq`, `gemini`). You control the exact fallback order (`AI_PROVIDER_ORDER`), **`fast` vs. `strong` per-task model tiers** (`coverLetter` = `fast`, `cv` = `strong`, `prep` = `strong`), and live model selection inside **Settings → Edit AI Routing**.

On **HTTP `429`**, **HTTP `404` (retired/deprecated model)**, auth errors (`401`/`403`), or timeouts, Local JobAgent cools down the failing model (`60m` for `401`/`403`/`404`, `Retry-After` or `60s` for `429`), displays a subtle amber **Provider failover** note inside the modal, tries the next configured provider, and finally falls back to the **\$0 offline deterministic engine**.

1. **Option 1 — Local Ollama (Best Privacy, Unlimited, Offline)**
   - Install from https://ollama.com/ and pull a lightweight model:
     ```bash
     ollama pull llama3.2
     ```
   - Add to `.env.local`:
     ```env
     OLLAMA_URL=http://127.0.0.1:11434
     OLLAMA_MODEL_FAST=llama3.2
     OLLAMA_MODEL_STRONG=qwen2.5-coder:7b
     ```
2. **Option 2 — Groq Free Tier (Fast Cloud Fallback)**
   - Create a free account at https://console.groq.com/ and generate an API key.
   - Check active free-tier text models at https://console.groq.com/docs/models (older Llama IDs may be enterprise-only; current defaults are `openai/gpt-oss-20b` fast / `openai/gpt-oss-120b` strong).
   - Add to `.env.local`:
     ```env
     GROQ_API_KEY=gsk_your_key_here
     ```
3. **Option 3 — Google AI Studio / Gemini Free Tier (No Credit Card Required)**
   - Sign in at https://aistudio.google.com/ and click **Get API key** (no billing card needed for free-tier Flash models).
   - Current defaults verified Dec 2026: `gemini-3.5-flash-lite` (fast) / `gemini-3.8-flash` (strong).
   - Add to `.env.local`:
     ```env
     GEMINI_API_KEY=your_key_here
     ```
   - **Privacy note:** On Google AI Studio's free tier, prompts may be used to improve Google products — avoid pasting confidential info or passwords.
4. **Option 4 — OpenRouter (`:free` or paid models)**
   - Add `OPENROUTER_API_KEY=sk-or-...` to `.env.local` (default: `meta-llama/llama-3.3-70b-instruct:free`; preset includes `openai/gpt-6-luna`).
5. **Option 5 — Paid OpenAI or Anthropic Claude (Optional)**
   - OpenAI (`OPENAI_API_KEY`): current defaults `gpt-6-luna` (fast) / `gpt-6.2-sol` (strong), preset `gpt-6.1-terra`. *(Older `gpt-4o-mini` / `gpt-4o` are flagged for shutdown on Jan 14, 2027 — Settings shows a 1-click swap warning!)*
   - Anthropic (`ANTHROPIC_API_KEY`): current defaults `claude-haiku-5-5` (fast) / `claude-sonnet-5-5` (strong), preset `claude-sonnet-4-6`. *(Older `claude-3-5-haiku-latest` and `claude-sonnet-4-20250514` are retired and flagged automatically.)*
6. **Option 6 — Zero AI Forever**
   - Leave **all AI keys blank**. `scripts/tailor.mjs` still computes keyword match scores (`40–98%`), matched/missing keyword chips, clean first-person cover letters, tailored PDF CVs, and Interview Prep & Q&A purely from `config/profile.json`.

### Keeping Models From Going Stale (Built Into Settings)
- Click **Settings → Refresh Models** to query each configured provider's live `/models` endpoint server-side (your API keys never leave Node.js) and populate dropdowns with models active on your account today.
- Any deprecated or missing model triggers an amber warning banner with a 1-click **`Use <replacement>`** button.
- Click **Settings → Test AI Routing** to ping each configured provider and inspect latency, status, and warnings before batch work.
- Optional custom order in `.env.local`: `AI_PROVIDER_ORDER=groq,gemini,openrouter,ollama` (or edit visually in **Settings → Edit AI Routing**, saved to gitignored `config/ai-preferences.json`).

*(Never commit `.env.local` or paste API keys into chat, code, or screenshots.)*

---

## Part 3: What Happens When a Free AI Usage Limit Is Exceeded?

Nothing breaks and no job data is lost:
1. **Your server & data keep working 100% normally.** Because `server.mjs`, `discover.mjs`, `gmail-sync.mjs`, and `playwright-apply.mjs` do **not** call any paid AI API, hitting a coding agent's or chat app's free limit never stops your dashboard, Gmail sync, or autofill.
2. **Written form answers still work.** Playwright fills open-ended fields straight from your own `config/profile.json` → `answers` (no LLM call required).
3. **If your AI agent stops mid-edit due to quota / rate limit (`429`):**
   - **Check what changed first:** run `git status` and `git diff` in your terminal.
   - **Verify syntax before running:** `node --check scripts/server.mjs` (or revert any half-written file with `git checkout -- <file>`).
   - **Switch to a backup free option:**
     1. Switch model/provider inside your IDE (e.g. Copilot Free ↔ Gemini free tier ↔ OpenRouter `:free` ↔ **local Ollama**).
     2. Or edit the remaining lines yourself (every file is small, readable plain JS/JSON).
     3. Or simply wait for the rolling reset window (usually a few hours or next day) and resume from your saved `git commit`.
4. **Prevent losing work:** Ask your agent to work in **small steps** and run `git commit` after each working change.

---

## Part 4: Free Job Discovery API Keys, Non-Gmail IMAP & Calendar (.ics)

### A. Free Job Discovery API Keys (Optional — Wider Local & Global Jobs)
Remember: **Reed UK, NHS Jobs UK, Remotive, Arbeitnow, and Himalayas work with zero API keys.** Add the free keys below if you want wider coverage in any country:

1. **Adzuna Free API (Global — white-collar, blue-collar, trades, retail, hospitality, care)**
   - Register free (no credit card) at https://developer.adzuna.com/
   - Copy your **`app_id`** and **`app_key`**.
   - Add to `.env.local` (change `ADZUNA_COUNTRY` to `gb`, `us`, `ca`, `au`, `de`, `fr`, `in`, `nl`, `nz`, `sg`, or `za`):
     ```env
     ADZUNA_APP_ID=your_app_id
     ADZUNA_APP_KEY=your_app_key
     ADZUNA_COUNTRY=gb
     ```
2. **Reed UK Official Free API (Optional — falls back to zero-key public Reed search if blank)**
   - Sign up at https://www.reed.co.uk/developers and request a free API key.
   - Add to `.env.local`:
     ```env
     REED_API_KEY=your_reed_api_key
     ```
   - *(Local JobAgent automatically sends HTTP Basic Auth with your key and a blank password.)*
3. **Google Alerts RSS (Free, No API Key — Any Country / Any Local Trade)**
   - Visit https://www.google.com/alerts and create an alert like `site:indeed.co.uk forklift driver Birmingham`.
   - Set **Deliver to → RSS feed**, copy the feed URL, and paste it into **My Profile → Custom RSS / Atom Feeds** (or `CUSTOM_RSS_FEEDS` in `.env.local`).

### B. Non-Gmail IMAP & SMTP Connections (App Passwords)
Open **Settings → Email Provider Presets (IMAP & SMTP)** to copy the exact host/port snippet for your inbox:
- **Gmail:** Enable 2-Step Verification → https://myaccount.google.com/apppasswords → 16-char password (`imap.gmail.com:993`, `smtp.gmail.com:465`).
- **Outlook / Hotmail:** Account Security → 2-Step Verification → App Password (`outlook.office365.com:993`, `smtp-mail.outlook.com:587`). *(Work/Microsoft 365 orgs may require admin-enabled IMAP/App Passwords.)*
- **Yahoo Mail:** Account Security → Generate App Password (`imap.mail.yahoo.com:993`, `smtp.mail.yahoo.com:465`).
- **iCloud Mail:** https://account.apple.com/ → Sign-In & Security → App-Specific Passwords (`imap.mail.me.com:993`, `smtp.mail.me.com:587`).
- **Fastmail:** Settings → Privacy & Security → App Passwords (`imap.fastmail.com:993`, `smtp.fastmail.com:465`).
- Click **Settings → Test IMAP Connection** to verify read-only before running a full sync.
- **Auto-label LinkedIn out of Inbox & highlight pending actions:** Because `gmail-sync.mjs` scans `[Gmail]/All Mail`, you can safely keep LinkedIn noise out of your Inbox via a Gmail filter (`from:(@linkedin.com OR @e.linkedin.com)` → *Skip the Inbox* + *Apply label `LinkedIn`*), OR opt in via `.env.local` (`GMAIL_LABEL_LINKEDIN=true`, `GMAIL_LABEL_ACTION_NEEDED=true`). Both default to `false` so your inbox is never altered unexpectedly.

### C. Calendar Integration (Google Calendar, Apple Calendar & Outlook — Zero OAuth!)
Local JobAgent generates standard **RFC 5545 `.ics` calendar files** with **no OAuth setup or API keys**:
- **Single role:** In **Applied Roles**, click **More ▾ → Add to Calendar (.ics)** to download a reminder for an Interview, Assessment, Offer review, or 7-day Follow-Up.
- **All active roles:** Click **Calendar (.ics)** next to **Export CSV** in **Applied Roles** to download reminders for every Interview, Assessment, Offer, and Awaiting Response application.
- **Import:** Double-click the `.ics` file (Apple Calendar / Outlook), or in **Google Calendar** go to **Settings → Import & export → Import**.

---

## Quick Checklist — Is Everything Covered?
- [x] Runs on PC/Mac/Linux with `$0` AI cost and zero API keys
- [x] Safe mobile access (`HOST=0.0.0.0` on home Wi-Fi or Tailscale; `127.0.0.1` default)
- [x] Responsive mobile card UI verified at `390px` with zero horizontal overflow
- [x] Android Termux option documented for tracker/discovery/Gmail sync
- [x] Free cloud + paid + unlimited local (Ollama) AI options with live `/models` & deprecation warnings
- [x] Clear recovery plan when free AI rate limits (`429`) or retired models (`404`) hit
- [x] Privacy guardrails (`.env.local`, `config/ai-preferences.json`, `cv/`, `local_storage_records/` git-ignored)
- [x] Separate no-chatbot portfolio guide included (`PORTFOLIO_BUILD_GUIDE.md`)
