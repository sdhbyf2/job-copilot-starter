/**
 * Local JobAgent preflight diagnostic — https://github.com/sdhbyf2/local-jobagent
 * @author @sdhbyf2
 * @license MIT
 *
 * Read-only health check. NEVER prints API keys, App Passwords, emails, or personal data.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ROOT_DIR,
  STORAGE_DIR,
  ENV_LOCAL_PATH,
  PROFILE_FILE,
  loadEnvLocal,
  loadProfile,
  loadAiPreferences,
  getMasterCvPath,
} from "./copilot-helpers.mjs";
import {
  listConfiguredAiProviders,
  getConfiguredModelWarnings,
} from "./tailor.mjs";

const __filename = fileURLToPath(import.meta.url);

export function runDoctor({ env = null, profile = null, aiPrefs = null } = {}) {
  if (!env) loadEnvLocal();
  const activeEnv = env || process.env;
  const activeProfile = profile || loadProfile();
  const activeAiPrefs = aiPrefs || loadAiPreferences();
  const checks = [];

  // 1) Node.js version
  const nodeMajor = Number(process.versions.node.split(".")[0] || 0);
  checks.push({
    name: "Node.js",
    status: nodeMajor >= 20 ? "ok" : "fail",
    detail: `v${process.versions.node}${nodeMajor >= 20 ? "" : " (requires >= 20)"}`,
  });

  // 2) config/profile.json placeholder check (reports field names only, never values)
  const placeholders = [];
  if (!fs.existsSync(PROFILE_FILE)) {
    checks.push({ name: "config/profile.json", status: "warn", detail: "File missing (copy/create profile)" });
  } else {
    if (/YOUR FULL NAME/i.test(activeProfile.fullName || "")) placeholders.push("fullName");
    if (/example\.com/i.test(activeProfile.email || "")) placeholders.push("email");
    if (/your-handle/i.test(activeProfile?.links?.linkedin || "")) placeholders.push("links.linkedin");
    const kws = activeProfile?.preferences?.searchKeywords || [];
    if (!kws.length || kws.some((k) => /replace with/i.test(k))) placeholders.push("preferences.searchKeywords");
    if (/^write a /i.test(activeProfile?.answers?.summary || "")) placeholders.push("answers.summary");
    checks.push({
      name: "config/profile.json",
      status: placeholders.length ? "warn" : "ok",
      detail: placeholders.length
        ? `Placeholder field(s) still set: ${placeholders.join(", ")}`
        : "Configured (no default placeholders detected)",
    });
  }

  // 3) Master CV file (optional for shift/local forms without CV upload)
  const cvPath = getMasterCvPath(activeProfile);
  checks.push({
    name: "Master CV PDF",
    status: cvPath ? "ok" : "warn",
    detail: cvPath ? `Found (${path.basename(cvPath)})` : "Not found in cv/ (optional for non-CV forms; required for CV upload/email attach)",
  });

  // 4) .env.local presence & non-secret boolean flags
  const hasEnvFile = fs.existsSync(ENV_LOCAL_PATH);
  const imapSet = Boolean(activeEnv.GMAIL_USER && activeEnv.GMAIL_APP_PASSWORD);
  const smtpSet = Boolean((activeEnv.SMTP_USER || activeEnv.GMAIL_USER) && (activeEnv.SMTP_PASS || activeEnv.GMAIL_APP_PASSWORD));
  checks.push({
    name: ".env.local",
    status: hasEnvFile ? "ok" : "warn",
    detail: hasEnvFile
      ? `Present (IMAP: ${imapSet ? "set" : "unset"}, SMTP: ${smtpSet ? "set" : "unset"})`
      : "Not created yet (optional — copy .env.example to .env.local)",
  });

  // 5) Discovery feeds
  const adzunaSet = Boolean(activeEnv.ADZUNA_APP_ID && activeEnv.ADZUNA_APP_KEY);
  const reedKeySet = Boolean(activeEnv.REED_API_KEY);
  const rssCount = (activeProfile?.preferences?.rssFeeds || []).length +
    String(activeEnv.CUSTOM_RSS_FEEDS || "").split(",").map((x) => x.trim()).filter((x) => /^https?:\/\//i.test(x)).length;
  checks.push({
    name: "Discovery sources",
    status: "ok",
    detail: `Zero-key active (Reed UK, NHS Jobs, Remotive, Arbeitnow, Himalayas) | Adzuna API: ${adzunaSet ? "set" : "unset"} | Reed API key: ${reedKeySet ? "set" : "unset"} | Custom RSS: ${rssCount}`,
  });

  // 6) AI routing & deprecation warnings (model IDs only, never keys)
  const providers = listConfiguredAiProviders(activeEnv, activeAiPrefs, "coverLetter");
  const warnings = getConfiguredModelWarnings(activeEnv, activeAiPrefs);
  checks.push({
    name: "AI routing",
    status: warnings.length ? "warn" : "ok",
    detail: providers.length
      ? `${providers.join(" -> ")} -> local-deterministic${warnings.length ? ` (${warnings.length} deprecation warning(s): ${warnings.map((w) => `${w.provider}:${w.model}->${w.replacement}`).join(", ")})` : ""}`
      : "No AI keys set — running $0 local-deterministic engine",
  });

  // 7) Server binding safety
  const host = String(activeEnv.HOST || "127.0.0.1");
  checks.push({
    name: "Server binding",
    status: host === "0.0.0.0" ? "warn" : "ok",
    detail: host === "0.0.0.0"
      ? "0.0.0.0 (LAN mode — use only on trusted Wi-Fi or Tailscale, no login wall)"
      : `${host} (local only)`,
  });

  // 8) Playwright package installed
  const hasPlaywright = fs.existsSync(path.join(ROOT_DIR, "node_modules", "playwright"));
  checks.push({
    name: "Playwright",
    status: hasPlaywright ? "ok" : "warn",
    detail: hasPlaywright ? "Installed" : "Not installed yet (run: npm install; optional if using tracker/Docker only)",
  });

  // 9) Calendar sync readiness (booleans only, never prints tokens)
  const gCalSet = Boolean(activeEnv.GOOGLE_CLIENT_ID && activeEnv.GOOGLE_CLIENT_SECRET && activeEnv.GOOGLE_REFRESH_TOKEN);
  const caldavSet = Boolean(activeEnv.CALDAV_URL && activeEnv.CALDAV_USER && activeEnv.CALDAV_PASS);
  checks.push({
    name: "Calendar sync",
    status: "ok",
    detail: `Google Calendar: ${gCalSet ? "set" : "unset"} | CalDAV: ${caldavSet ? "set" : "unset"} | Live .ics feed: ready`,
  });

  // 10) Writable local storage directory
  let storageOk = false;
  try {
    fs.mkdirSync(STORAGE_DIR, { recursive: true });
    fs.accessSync(STORAGE_DIR, fs.constants.W_OK);
    storageOk = true;
  } catch {}
  checks.push({
    name: "local_storage_records/",
    status: storageOk ? "ok" : "fail",
    detail: storageOk ? "Writable" : "Not writable",
  });

  return {
    ok: !checks.some((c) => c.status === "fail"),
    checks,
  };
}

if (process.argv[1] === __filename) {
  const report = runDoctor();
  const icons = { ok: "[OK]  ", warn: "[WARN]", fail: "[FAIL]" };
  console.log("Local JobAgent Preflight Doctor (read-only, zero secrets printed)\n");
  for (const c of report.checks) {
    console.log(`${icons[c.status] || "[INFO]"} ${c.name}: ${c.detail}`);
  }
  console.log(`\nResult: ${report.ok ? "READY" : "NEEDS ATTENTION"}`);
  process.exit(report.ok ? 0 : 1);
}
