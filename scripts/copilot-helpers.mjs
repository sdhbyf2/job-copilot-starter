/**
 * Local JobAgent — https://github.com/sdhbyf2/local-jobagent
 * @author @sdhbyf2
 * @license MIT
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, "..");
export const STORAGE_DIR = path.join(ROOT_DIR, "local_storage_records");
export const TAILORED_DIR = path.join(STORAGE_DIR, "tailored_cvs");
export const BROWSER_PROFILE_DIR = path.join(STORAGE_DIR, "browser_profile");
export const TRACKER_FILE = path.join(STORAGE_DIR, "job_applications.json");
export const SENT_LOG_FILE = path.join(STORAGE_DIR, "sent_log.json");
export const SEND_STATE_FILE = path.join(STORAGE_DIR, "send_state.json");
export const PROFILE_FILE = path.join(ROOT_DIR, "config", "profile.json");
export const AI_PREFS_FILE = path.join(ROOT_DIR, "config", "ai-preferences.json");
export const ENV_LOCAL_PATH = path.join(ROOT_DIR, ".env.local");

export const APPLIED_STATUSES = [
  "Applied",
  "Awaiting Response",
  "Assessment",
  "Interview",
  "Interview Lost",
  "Not Selected",
  "Closed / On Hold",
  "Email Bounced",
  "Offer",
];

export function ensureDirs() {
  for (const dir of [STORAGE_DIR, TAILORED_DIR, path.join(ROOT_DIR, "cv"), path.join(ROOT_DIR, "config")]) {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  }
}

export function loadEnvLocal() {
  if (!fs.existsSync(ENV_LOCAL_PATH)) return;
  for (const line of fs.readFileSync(ENV_LOCAL_PATH, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
  }
}

export function loadProfile() {
  ensureDirs();
  if (!fs.existsSync(PROFILE_FILE)) return {};
  try {
    return JSON.parse(fs.readFileSync(PROFILE_FILE, "utf8"));
  } catch {
    return {};
  }
}

export function saveProfile(profile) {
  ensureDirs();
  fs.writeFileSync(PROFILE_FILE, JSON.stringify(profile, null, 2), "utf8");
}

export function loadAiPreferences() {
  ensureDirs();
  if (!fs.existsSync(AI_PREFS_FILE)) return {};
  try {
    const data = JSON.parse(fs.readFileSync(AI_PREFS_FILE, "utf8"));
    return data && typeof data === "object" ? data : {};
  } catch {
    return {};
  }
}

export function saveAiPreferences(prefs) {
  ensureDirs();
  fs.writeFileSync(AI_PREFS_FILE, JSON.stringify(prefs, null, 2), "utf8");
}

export function loadTracker() {
  ensureDirs();
  if (!fs.existsSync(TRACKER_FILE)) return [];
  try {
    const data = JSON.parse(fs.readFileSync(TRACKER_FILE, "utf8"));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export function saveTracker(jobs) {
  ensureDirs();
  fs.writeFileSync(TRACKER_FILE, JSON.stringify(jobs, null, 2), "utf8");
}

export function loadSentLog() {
  ensureDirs();
  if (!fs.existsSync(SENT_LOG_FILE)) return [];
  try {
    const data = JSON.parse(fs.readFileSync(SENT_LOG_FILE, "utf8"));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export function appendSentLog(entry) {
  const list = loadSentLog();
  list.unshift({
    id: `sent-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    sentAt: new Date().toISOString(),
    ...entry,
  });
  fs.writeFileSync(SENT_LOG_FILE, JSON.stringify(list, null, 2), "utf8");
}

export function normalizeCompany(name = "") {
  return String(name || "")
    .toLowerCase()
    .replace(/\b(?:limited|ltd|plc|inc|llc|uk|group|corp|holdings|services)\b/g, "")
    .replace(/[^a-z0-9]+/g, "")
    .trim();
}

export function stripHtml(html = "") {
  return String(html || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();
}

export function getMasterCvPath(profile = loadProfile()) {
  const rel = profile?.cv?.masterFile || "";
  if (!rel) return "";
  const full = path.isAbsolute(rel) ? rel : path.join(ROOT_DIR, rel);
  return fs.existsSync(full) ? full : "";
}

export function getPreferredCvPath(job = null, profile = loadProfile()) {
  if (job?.tailoredPdfFile) {
    const safeName = path.basename(String(job.tailoredPdfFile));
    const tailored = path.join(TAILORED_DIR, safeName);
    if (fs.existsSync(tailored)) return tailored;
  }
  return getMasterCvPath(profile);
}

export function daysSince(iso = "") {
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return 0;
  return Math.max(0, Math.floor((Date.now() - ms) / 86400000));
}

export function pickAnswerForQuestion(question = "", job = {}, profile = loadProfile()) {
  const q = String(question || "").toLowerCase();
  const ans = profile?.answers || {};
  const pref = profile?.preferences || {};
  const company = job?.company || "your team";
  const title = job?.title || "this role";
  const clean = (v) => {
    const s = String(v || "").trim();
    return (!s || /^(?:write a |describe |replace with|add your |update this with your real)/i.test(s)) ? "" : s;
  };
  if (/(?:licen[cs]e|cscs|dbs|sia|forklift|hgv|cpcs|food\s*hygiene|first\s*aid|certif|ticket|badge|card|nvq|qualification)/i.test(q) && clean(pref.certifications)) {
    return clean(pref.certifications);
  }
  if (/(?:shift|availab|weekend|night|morning|evening|hours|schedule|flexible|start\s*date|notice\s*period|when\s+can\s+you\s+start)/i.test(q) && (clean(pref.availability) || clean(pref.noticePeriod))) {
    return [clean(pref.availability), clean(pref.noticePeriod) ? `Notice/start: ${clean(pref.noticePeriod)}` : ""].filter(Boolean).join(". ");
  }
  if (/(?:right\s*to\s*work|eligib.*work|visa|sponsor|authoriz|permit)/i.test(q) && clean(pref.workAuthorizationNote)) {
    return clean(pref.workAuthorizationNote);
  }
  if (/(?:salary|hourly|pay\s*rate|wage|compensation|rate\s*expect)/i.test(q) && clean(pref.salaryExpectation)) {
    return clean(pref.salaryExpectation);
  }
  if (/stakeholder|client|customer|manager|colleague|cross[-\s]?functional|communication/i.test(q) && clean(ans.stakeholderExample)) {
    return clean(ans.stakeholderExample);
  }
  if (/project|achievement|proud|challenge|example|built|delivered|recent\s+work|hard\s*problem/i.test(q) && clean(ans.recentProjectOrAchievement)) {
    return clean(ans.recentProjectOrAchievement);
  }
  if (/motivat|why.*(?:interested|apply|join|excited|want.*work|role)|1.?2\s+sentences/i.test(q) && clean(ans.motivation)) {
    return clean(ans.motivation).replace(/\{company\}/gi, company).replace(/\{role\}/gi, title);
  }
  return clean(ans.summary) || clean(ans.motivation) || clean(ans.recentProjectOrAchievement) || "";
}

function escapeIcsText(s = "") {
  return String(s ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function formatIcsUtc(dateObj) {
  const iso = dateObj.toISOString();
  return iso.replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

export function buildCalendarEventsIcs(jobs = []) {
  const list = Array.isArray(jobs) ? jobs : [jobs];
  const nowStamp = formatIcsUtc(new Date());
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Local JobAgent//github.com/sdhbyf2/local-jobagent//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
  ];
  for (const job of list) {
    if (!job || !job.id) continue;
    const st = String(job.status || "Awaiting Response");
    const baseMs = job.appliedAt ? new Date(job.appliedAt).getTime() : Date.now();
    const validBase = Number.isNaN(baseMs) ? Date.now() : baseMs;
    const isAction = Boolean(job.interviewAt) || st === "Interview" || st === "Assessment" || st === "Offer";
    const parsedInt = job.interviewAt ? new Date(job.interviewAt) : null;
    const startDate = parsedInt && !Number.isNaN(parsedInt.getTime())
      ? parsedInt
      : isAction
        ? new Date(Date.now() + 24 * 3600 * 1000)
        : new Date(Math.max(Date.now() + 3600 * 1000, validBase + 7 * 86400 * 1000));
    if (!parsedInt || Number.isNaN(parsedInt.getTime())) {
      startDate.setMinutes(0, 0, 0);
      if (isAction) startDate.setHours(10);
    }
    const endDate = new Date(startDate.getTime() + (isAction ? 60 : 30) * 60 * 1000);
    const label = st === "Interview"
      ? `Interview: ${job.company || "Employer"} — ${job.title || "Role"}`
      : st === "Assessment"
        ? `Assessment: ${job.company || "Employer"} — ${job.title || "Role"}`
        : st === "Offer"
          ? `Offer Review: ${job.company || "Employer"} — ${job.title || "Role"}`
          : `Follow up: ${job.company || "Employer"} — ${job.title || "Role"}`;
    const descParts = [
      `Status: ${st}`,
      job.portal ? `Portal: ${job.portal}` : "",
      job.location ? `Location: ${job.location}` : "",
      job.outcomeReason ? `Notes: ${job.outcomeReason}` : "",
      job.applyUrl ? `Link: ${job.applyUrl}` : "",
      "Generated by Local JobAgent (adjust time as needed).",
    ].filter(Boolean);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${escapeIcsText(String(job.id))}@local-jobagent`,
      `DTSTAMP:${nowStamp}`,
      `DTSTART:${formatIcsUtc(startDate)}`,
      `DTEND:${formatIcsUtc(endDate)}`,
      `SUMMARY:${escapeIcsText(label)}`,
      `DESCRIPTION:${escapeIcsText(descParts.join("\n"))}`,
      ...(job.location ? [`LOCATION:${escapeIcsText(job.location)}`] : []),
      ...(job.applyUrl && /^https?:\/\//i.test(job.applyUrl) ? [`URL:${job.applyUrl}`] : []),
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR", "");
  return lines.join("\r\n");
}
