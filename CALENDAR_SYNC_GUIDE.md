# Calendar Sync Setup Guide (2026 Verified Steps)

Local JobAgent supports **3 zero-dependency ways** to keep your **Interviews, Assessments, Offers, and 7-day Follow-Ups** synced with your calendar — with exact date/time support via **Applied Roles → More ▾ → Interview / Assessment Date & Time**.

> **Security Rule (for users & AI agents):** Never paste `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, `CALDAV_PASS`, or your `.ics` feed token into chat or commit `.env.local` to git. Type secrets directly into `.env.local`.

---

## Option 1 — Google Calendar API (Real Two-Way Sync, Free)

Creates, updates (when you reschedule `interviewAt`), and removes (when a role moves to `Not Selected` / `Closed / On Hold` / `Interview Lost`) events directly in Google Calendar.

### Step 1: Enable Google Calendar API
1. Open the [Google Cloud Console](https://console.cloud.google.com/) and create or pick a project (e.g. `local-jobagent`).
2. Go to **APIs & Services → Library** → search **Google Calendar API** → click **Enable**.

### Step 2: Configure Google Auth Platform (Consent Screen)
1. Go to **APIs & Services → OAuth consent screen** (under **Google Auth Platform**).
2. Choose **External** (for personal Gmail) → enter App name (`Local JobAgent`), your support email, and developer email → save.
3. Under **Scopes / Data Access**, add:
   ```text
   https://www.googleapis.com/auth/calendar.events
   ```
4. **Crucial:** If the publishing status is **Testing**, add your own Google email under **Audience → Test users** — otherwise Google returns `403: access_denied`.

### Step 3: Create an OAuth Client ID
1. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**.
2. Select **Web application** (or **Desktop app**).
3. Under **Authorized redirect URIs**, add:
   ```text
   http://127.0.0.1:4456/oauth/callback
   ```
4. Copy **Client ID** and **Client Secret** into `.env.local`:
   ```env
   GOOGLE_CLIENT_ID=your_client_id.apps.googleusercontent.com
   GOOGLE_CLIENT_SECRET=your_client_secret
   GOOGLE_CALENDAR_ID=primary
   ```

### Step 4: Get Your Refresh Token (1-Command Helper)
1. Print your authorization link (automatically includes `access_type=offline&prompt=consent`):
   ```bash
   node scripts/calendar-sync.mjs --google-auth
   ```
2. Open the printed URL in your browser, approve access, and copy the `code=...` parameter from the redirected URL (`http://127.0.0.1:4456/oauth/callback?code=...` — it is normal if that page says `Not found`).
3. Exchange the code for a refresh token:
   ```bash
   node scripts/calendar-sync.mjs --google-exchange "YOUR_CODE"
   ```
4. Paste the printed `GOOGLE_REFRESH_TOKEN=...` line into `.env.local`.
5. Test safely (read-only dry run), then sync:
   ```bash
   npm run sync-calendar:dry
   npm run sync-calendar
   ```

> **Lifecycle Notes (Google OAuth):**
> - Access tokens auto-refresh every hour behind the scenes.
> - Refresh tokens stay valid unless revoked, **unused for 6 months**, or you generate more than 100 tokens for the same Client ID/account.
> - If you see `invalid_grant`, re-run Step 4 (`--google-auth` → `--google-exchange`).

---

## Option 2 — CalDAV Sync (iCloud, Fastmail, Nextcloud, Zoho — ~1 Minute)

Uses standard HTTPS `PUT` / `DELETE` with an **App Password** (no OAuth project needed!).

| Provider | `CALDAV_URL` | App Password Steps |
| --- | --- | --- |
| **Apple iCloud** | Copy your calendar collection URL from a CalDAV client *(base server: `https://caldav.icloud.com/`)* | Go to [account.apple.com](https://account.apple.com/) → **Sign-In and Security → App-Specific Passwords** → generate `xxxx-xxxx-xxxx-xxxx` |
| **Fastmail** | `https://caldav.fastmail.com/dav/calendars/user/YOUR_EMAIL/Default/` *(verify in Settings → Calendars)* | **Settings → Privacy & Security → Connected apps & API tokens → New app password** (enable **Calendars / CalDAV**) |
| **Nextcloud** | **Calendar app → Settings & import → Copy iOS/macOS CalDAV URL** (`https://your-host/remote.php/dav/calendars/USER/CALENDAR/`) | Avatar → **Settings → Security → Devices & sessions → Create new app password** |

Add to `.env.local`:
```env
CALDAV_URL=https://caldav.fastmail.com/dav/calendars/user/you@example.com/Default/
CALDAV_USER=you@example.com
CALDAV_PASS=your_app_password
```
Then click **Settings → Test Calendar Sync** (or run `npm run sync-calendar:dry`) and **Applied Roles → Sync Calendar**.

---

## Option 3 — Live Subscribable `.ics` Feed (Zero API Keys)

1. Open **Settings → Calendar Sync** and copy your private **Live `.ics` Feed URL** (`http://127.0.0.1:4456/api/calendar-feed.ics?token=...`).
   - Protected by a random 24-byte token saved in gitignored `local_storage_records/calendar_feed_token.txt` (override with `CALENDAR_FEED_TOKEN` in `.env.local`).
2. **Subscribe in your calendar app:**
   - **Apple Calendar (macOS):** `File → New Calendar Subscription…` → paste URL → set auto-refresh (e.g. every hour).
   - **Outlook / Thunderbird:** Subscribe from URL → paste URL.
   - **Google Calendar note:** Google's *"From URL"* requires a publicly reachable HTTPS endpoint — it **cannot** read `127.0.0.1`. For Google Calendar, use **Option 1 (Google Calendar API)** above, or click **Calendar (.ics)** for one-time import.

---

## Copy-Paste Prompt for AI Coding Agents

```text
Read AGENTS.md and CALENDAR_SYNC_GUIDE.md. Help me set up calendar sync safely:
- Which calendar I use: [Google Calendar / iCloud / Fastmail / Nextcloud / Live .ics Feed]
- Do NOT ask me to paste passwords, client secrets, or refresh tokens into chat.
- Tell me the exact non-secret lines to add to .env.local, verify `npm run doctor` and
  `npm run sync-calendar:dry`, and make sure `.env.local` and `local_storage_records/`
  remain gitignored.
```
