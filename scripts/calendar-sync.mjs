/**
 * Local JobAgent — Zero-Dependency Calendar Sync (Google Calendar REST, CalDAV & Live .ics Feed)
 * https://github.com/sdhbyf2/local-jobagent
 * @author @sdhbyf2
 * @license MIT
 *
 * All credentials are read strictly from .env.local / process.env.
 * Never logs or returns access tokens, refresh tokens, client secrets, or App Passwords.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import {
  STORAGE_DIR,
  ensureDirs,
  loadEnvLocal,
  loadTracker,
  saveTracker,
  buildCalendarEventsIcs,
} from "./copilot-helpers.mjs";

const __filename = fileURLToPath(import.meta.url);
const FEED_TOKEN_FILE = path.join(STORAGE_DIR, "calendar_feed_token.txt");
const ACTIVE_CAL_STATUSES = new Set(["Interview", "Assessment", "Offer", "Awaiting Response", "Applied"]);
const CLOSED_CAL_STATUSES = new Set(["Not Selected", "Closed / On Hold", "Interview Lost", "Email Bounced", "Archived"]);

export function getOrCreateCalendarFeedToken(env = process.env) {
  const fromEnv = String(env.CALENDAR_FEED_TOKEN || "").trim();
  if (fromEnv.length >= 16) return fromEnv;
  ensureDirs();
  if (fs.existsSync(FEED_TOKEN_FILE)) {
    const saved = fs.readFileSync(FEED_TOKEN_FILE, "utf8").trim();
    if (saved.length >= 16) return saved;
  }
  const tok = crypto.randomBytes(24).toString("hex");
  fs.writeFileSync(FEED_TOKEN_FILE, tok, "utf8");
  return tok;
}

export function verifyCalendarFeedToken(provided = "", env = process.env) {
  const expected = getOrCreateCalendarFeedToken(env);
  const a = Buffer.from(String(provided || ""), "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || a.length === 0) return false;
  return crypto.timingSafeEqual(a, b);
}

export function getCalendarConfigStatus(env = process.env) {
  const googleConfigured = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REFRESH_TOKEN);
  const caldavConfigured = Boolean(env.CALDAV_URL && env.CALDAV_USER && env.CALDAV_PASS);
  return {
    googleConfigured,
    googleCalendarId: String(env.GOOGLE_CALENDAR_ID || "primary").trim() || "primary",
    caldavConfigured,
    caldavHost: (() => {
      try { return env.CALDAV_URL ? new URL(env.CALDAV_URL).host : ""; } catch { return ""; }
    })(),
    feedTokenReady: true,
  };
}

export function shouldSyncJobToCalendar(job = {}) {
  const st = String(job?.status || "");
  if (CLOSED_CAL_STATUSES.has(st)) return "delete";
  if (job?.interviewAt || ["Interview", "Assessment", "Offer"].includes(st)) return "upsert";
  if (st === "Awaiting Response" || st === "Applied") {
    const baseMs = job?.appliedAt ? new Date(job.appliedAt).getTime() : NaN;
    if (!Number.isNaN(baseMs) && Date.now() - baseMs >= 6 * 86400 * 1000) return "upsert";
  }
  return "skip";
}

export function buildCalendarEventModel(job = {}) {
  const st = String(job.status || "Awaiting Response");
  const isAction = Boolean(job.interviewAt) || ["Interview", "Assessment", "Offer"].includes(st);
  let start;
  if (job.interviewAt) {
    const parsed = new Date(job.interviewAt);
    start = Number.isNaN(parsed.getTime()) ? new Date(Date.now() + 86400 * 1000) : parsed;
  } else if (isAction) {
    start = new Date(Date.now() + 86400 * 1000);
    start.setMinutes(0, 0, 0);
    start.setHours(10);
  } else {
    const baseMs = job.appliedAt ? new Date(job.appliedAt).getTime() : Date.now();
    const valid = Number.isNaN(baseMs) ? Date.now() : baseMs;
    start = new Date(Math.max(Date.now() + 3600 * 1000, valid + 7 * 86400 * 1000));
    start.setMinutes(0, 0, 0);
  }
  const end = new Date(start.getTime() + (isAction ? 60 : 30) * 60 * 1000);
  const summary = st === "Interview"
    ? `Interview: ${job.company || "Employer"} — ${job.title || "Role"}`
    : st === "Assessment"
      ? `Assessment: ${job.company || "Employer"} — ${job.title || "Role"}`
      : st === "Offer"
        ? `Offer Review: ${job.company || "Employer"} — ${job.title || "Role"}`
        : `Follow up: ${job.company || "Employer"} — ${job.title || "Role"}`;
  const description = [
    `Status: ${st}`,
    job.portal ? `Portal: ${job.portal}` : "",
    job.location ? `Location: ${job.location}` : "",
    job.outcomeReason ? `Notes: ${job.outcomeReason}` : "",
    job.applyUrl && /^https?:\/\//i.test(job.applyUrl) ? `Link: ${job.applyUrl}` : "",
    "Synced by Local JobAgent (https://github.com/sdhbyf2/local-jobagent)",
  ].filter(Boolean).join("\n");
  const uid = `${String(job.id || "job").replace(/[^a-zA-Z0-9._-]/g, "-")}`;
  return { uid, summary, description, location: String(job.location || ""), url: job.applyUrl || "", start, end, status: st };
}

export function buildGoogleAuthUrl(env = process.env, redirectUri = "") {
  const clientId = String(env.GOOGLE_CLIENT_ID || "").trim();
  const redir = redirectUri || String(env.GOOGLE_REDIRECT_URI || "http://127.0.0.1:4456/oauth/callback").trim();
  if (!clientId) throw new Error("Set GOOGLE_CLIENT_ID in .env.local first.");
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redir,
    response_type: "code",
    scope: "https://www.googleapis.com/auth/calendar.events",
    access_type: "offline",
    prompt: "consent",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleAuthCode(code, env = process.env, { redirectUri = "", fetchImpl = fetch } = {}) {
  const clientId = String(env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = String(env.GOOGLE_CLIENT_SECRET || "").trim();
  const redir = redirectUri || String(env.GOOGLE_REDIRECT_URI || "http://127.0.0.1:4456/oauth/callback").trim();
  if (!clientId || !clientSecret) throw new Error("Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.local first.");
  const res = await fetchImpl("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code: String(code || "").trim(), client_id: clientId, client_secret: clientSecret, redirect_uri: redir, grant_type: "authorization_code" }).toString(),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.refresh_token) {
    throw new Error(data.error_description || data.error || `HTTP ${res.status} (ensure access_type=offline&prompt=consent)`);
  }
  return { refreshToken: data.refresh_token, expiresIn: data.expires_in };
}

async function fetchGoogleAccessToken(env, fetchImpl = fetch) {
  const res = await fetchImpl("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      client_secret: env.GOOGLE_CLIENT_SECRET,
      refresh_token: env.GOOGLE_REFRESH_TOKEN,
      grant_type: "refresh_token",
    }).toString(),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    const hint = data.error === "invalid_grant" ? " (refresh token revoked/expired — re-run OAuth flow)" : "";
    throw new Error(`Google OAuth HTTP ${res.status}${hint}`);
  }
  return data.access_token;
}

export async function syncGoogleCalendar(jobs, { env = process.env, dryRun = false, fetchImpl = fetch } = {}) {
  const calId = encodeURIComponent(String(env.GOOGLE_CALENDAR_ID || "primary").trim() || "primary");
  const token = await fetchGoogleAccessToken(env, fetchImpl);
  const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  let created = 0, updated = 0, deleted = 0, planned = 0;

  for (const job of jobs) {
    const action = shouldSyncJobToCalendar(job);
    if (action === "delete" && job.googleEventId) {
      if (dryRun) { planned += 1; continue; }
      const r = await fetchImpl(`https://www.googleapis.com/calendar/v3/calendars/${calId}/events/${encodeURIComponent(job.googleEventId)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15000),
      });
      if (r.ok || r.status === 404 || r.status === 410) {
        delete job.googleEventId;
        deleted += 1;
      }
      continue;
    }
    if (action !== "upsert") continue;
    if (dryRun) { planned += 1; continue; }
    const ev = buildCalendarEventModel(job);
    const payload = {
      summary: ev.summary,
      description: ev.description,
      location: ev.location || undefined,
      start: { dateTime: ev.start.toISOString() },
      end: { dateTime: ev.end.toISOString() },
      extendedProperties: { private: { localJobAgentId: ev.uid } },
    };
    if (job.googleEventId) {
      const r = await fetchImpl(`https://www.googleapis.com/calendar/v3/calendars/${calId}/events/${encodeURIComponent(job.googleEventId)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15000),
      });
      if (r.ok) { updated += 1; continue; }
      if (r.status !== 404 && r.status !== 410) throw new Error(`Google Calendar PATCH HTTP ${r.status}`);
    }
    const r = await fetchImpl(`https://www.googleapis.com/calendar/v3/calendars/${calId}/events`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || !d.id) throw new Error(`Google Calendar POST HTTP ${r.status}`);
    job.googleEventId = d.id;
    created += 1;
  }
  return { provider: "google", ok: true, dryRun, created, updated, deleted, planned };
}

export async function syncCalDav(jobs, { env = process.env, dryRun = false, fetchImpl = fetch } = {}) {
  const baseUrl = String(env.CALDAV_URL || "").trim().replace(/\/?$/, "/");
  if (!/^https?:\/\//i.test(baseUrl)) throw new Error("CALDAV_URL must start with https:// (or http:// for local Nextcloud).");
  const auth = `Basic ${Buffer.from(`${env.CALDAV_USER}:${env.CALDAV_PASS}`).toString("base64")}`;
  let upserted = 0, deleted = 0, planned = 0;

  for (const job of jobs) {
    const action = shouldSyncJobToCalendar(job);
    const ev = buildCalendarEventModel(job);
    const eventUrl = `${baseUrl}local-jobagent-${ev.uid}.ics`;
    if (action === "delete" && job.caldavSynced) {
      if (dryRun) { planned += 1; continue; }
      const r = await fetchImpl(eventUrl, { method: "DELETE", headers: { Authorization: auth }, signal: AbortSignal.timeout(15000) });
      if (r.ok || r.status === 404 || r.status === 410) {
        delete job.caldavSynced;
        deleted += 1;
      }
      continue;
    }
    if (action !== "upsert") continue;
    if (dryRun) { planned += 1; continue; }
    const ics = buildCalendarEventsIcs([job]);
    const r = await fetchImpl(eventUrl, {
      method: "PUT",
      headers: { Authorization: auth, "Content-Type": "text/calendar; charset=utf-8" },
      body: ics,
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok && r.status !== 201 && r.status !== 204) {
      throw new Error(`CalDAV PUT HTTP ${r.status} (verify CALDAV_URL points to a calendar collection ending in /)`);
    }
    job.caldavSynced = true;
    upserted += 1;
  }
  return { provider: "caldav", ok: true, dryRun, upserted, deleted, planned };
}

export async function syncCalendar({ dryRun = false, env = process.env, jobs = null, fetchImpl = fetch } = {}) {
  loadEnvLocal();
  const cfg = getCalendarConfigStatus(env);
  if (!cfg.googleConfigured && !cfg.caldavConfigured) {
    return {
      ok: false,
      error: "No calendar sync credentials set in .env.local yet. Configure Google Calendar OAuth or CalDAV — or subscribe to the live .ics feed (see CALENDAR_SYNC_GUIDE.md).",
    };
  }
  const owned = !Array.isArray(jobs);
  const tracker = owned ? loadTracker() : jobs;
  const results = [];
  if (cfg.googleConfigured) {
    results.push(await syncGoogleCalendar(tracker, { env, dryRun, fetchImpl }));
  }
  if (cfg.caldavConfigured) {
    results.push(await syncCalDav(tracker, { env, dryRun, fetchImpl }));
  }
  if (owned && !dryRun) saveTracker(tracker);
  return { ok: true, dryRun, results, syncedAt: new Date().toISOString() };
}

export function getCalendarFeedJobs(jobs = []) {
  return (jobs || []).filter((j) => ACTIVE_CAL_STATUSES.has(String(j?.status || "")) || Boolean(j?.interviewAt));
}

if (process.argv[1] === __filename) {
  loadEnvLocal();
  const args = process.argv.slice(2);
  if (args.includes("--google-auth")) {
    try {
      console.log("Open this URL in your browser, approve Calendar access, and copy the ?code=... value from the redirect URL:\n");
      console.log(buildGoogleAuthUrl(process.env));
      console.log("\nThen run:\n  node scripts/calendar-sync.mjs --google-exchange <CODE>");
    } catch (err) {
      console.error(err.message);
      process.exit(1);
    }
  } else if (args.includes("--google-exchange")) {
    const code = args[args.indexOf("--google-exchange") + 1];
    if (!code) { console.error("Missing authorization code."); process.exit(1); }
    exchangeGoogleAuthCode(code, process.env)
      .then((r) => console.log(`Add this line to .env.local (never share or commit it):\nGOOGLE_REFRESH_TOKEN=${r.refreshToken}`))
      .catch((err) => { console.error(err.message); process.exit(1); });
  } else {
    syncCalendar({ dryRun: args.includes("--dry-run") })
      .then((r) => console.log(JSON.stringify(r, null, 2)))
      .catch((err) => { console.error(err.message); process.exit(1); });
  }
}
