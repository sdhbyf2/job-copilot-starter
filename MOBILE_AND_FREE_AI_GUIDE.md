# Running on Mobile & Using Free AI Plans (Zero Budget Guide)

Good news first: **Job Copilot Starter itself requires ZERO paid AI plans, ZERO API keys, and ZERO subscriptions.** Job discovery, the responsive Applied Roles tracker, Gmail IMAP outcome sync, CSV export, and Playwright autofill all work permanently for **$0**.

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
git clone https://github.com/sdhbyf2/job-copilot-starter.git
cd job-copilot-starter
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

### 3. How to Add Local / Free AI Safely (Optional)
If you want to connect an optional AI helper later (e.g., for automatic cover-letter drafting inside `scripts/`):
- Put keys **only** in `.env.local` (never hardcode or commit them).
- Give your agent this prompt:
  ```text
  Read AGENTS.md. Add an optional AI helper with provider fallback:
  1) Try local Ollama (http://127.0.0.1:11434) if OLLAMA_MODEL is set
  2) Otherwise fall back to the free-tier API key in .env.local if present
  3) On HTTP 429 / quota exceeded / timeout, fall back cleanly to config/profile.json
     static answers without crashing or losing user data.
  ```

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

## Quick Checklist — Is Everything Covered?
- [x] Runs on PC/Mac/Linux with `$0` AI cost and zero API keys
- [x] Safe mobile access (`HOST=0.0.0.0` on home Wi-Fi or Tailscale; `127.0.0.1` default)
- [x] Responsive mobile card UI verified at `390px` with zero horizontal overflow
- [x] Android Termux option documented for tracker/discovery/Gmail sync
- [x] Free cloud + unlimited local (Ollama) AI options documented
- [x] Clear recovery plan when free AI rate limits / `429` errors hit
- [x] Privacy guardrails (`.env.local`, `cv/`, `local_storage_records/` git-ignored)
- [x] Separate no-chatbot portfolio guide included (`PORTFOLIO_BUILD_GUIDE.md`)
