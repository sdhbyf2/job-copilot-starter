/**
 * Local JobAgent — https://github.com/sdhbyf2/local-jobagent
 * @author @sdhbyf2
 * @license MIT
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TAILORED_DIR, ensureDirs, loadEnvLocal, loadProfile, loadAiPreferences, normalizeCompany } from "./copilot-helpers.mjs";

const __filename = fileURLToPath(import.meta.url);

const STOP_WORDS = new Set([
  "and", "are", "but", "can", "day", "for", "get", "has", "her", "him", "his", "how",
  "its", "new", "not", "now", "our", "out", "own", "per", "see", "the", "too", "two",
  "use", "via", "way", "who", "why", "yet", "you", "all", "also", "any", "been",
  "about", "above", "after", "again", "against", "being", "below", "between", "could",
  "during", "every", "first", "found", "great", "having", "including", "large", "learn",
  "level", "looking", "making", "other", "people", "please", "position", "product", "range",
  "really", "required", "responsibilities", "requirements", "right", "role", "salary",
  "should", "skills", "strong", "support", "system", "team", "their", "there", "these",
  "thing", "think", "those", "through", "today", "under", "using", "value", "where",
  "which", "while", "within", "without", "working", "would", "years", "across", "along",
  "apply", "based", "benefits", "build", "company", "experience", "flexible", "hybrid",
  "ideal", "impact", "join", "knowledge", "london", "office", "opportunity", "remote",
  "work", "with", "that", "this", "from", "have", "will", "your", "into", "more", "what",
]);

function extractTerms(text = "") {
  const words = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9+#./\s-]/g, " ")
    .split(/\s+/)
    .map((w) => w.replace(/^[./-]+|[./-]+$/g, ""))
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w) && !/^\d+$/.test(w));
  const counts = new Map();
  for (const w of words) counts.set(w, (counts.get(w) || 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([term]) => term);
}

export function scoreJobMatch(job = {}, profile = loadProfile()) {
  const jd = `${job.title || ""} ${job.description || ""}`;
  const jdTerms = extractTerms(jd).slice(0, 28);
  const profileBlob = [
    ...(profile?.preferences?.targetRoles || []),
    ...(profile?.preferences?.searchKeywords || []),
    profile?.answers?.summary || "",
    profile?.answers?.motivation || "",
    profile?.answers?.recentProjectOrAchievement || "",
    profile?.answers?.stakeholderExample || "",
  ].join(" ").toLowerCase();

  const matched = [];
  const missing = [];
  for (const term of jdTerms) {
    if (profileBlob.includes(term)) matched.push(term);
    else missing.push(term);
  }
  const baseScore = jdTerms.length
    ? Math.round(55 + (matched.length / jdTerms.length) * 40)
    : 75;
  return {
    score: Math.min(98, Math.max(40, baseScore)),
    matched: matched.slice(0, 10),
    missing: missing.slice(0, 8),
  };
}

export function buildDeterministicDraft(job = {}, profile = loadProfile(), match = null) {
  const info = match || scoreJobMatch(job, profile);
  const company = job.company || "your team";
  const role = job.title || "this role";
  const name = profile.fullName && !/YOUR FULL NAME/i.test(profile.fullName) ? profile.fullName : "Candidate";
  const summary = String(profile?.answers?.summary || "").trim();
  const motivationRaw = String(profile?.answers?.motivation || "").trim();
  const motivation = motivationRaw
    ? motivationRaw.replace(/\{company\}/gi, company).replace(/\{role\}/gi, role)
    : `I am excited to apply for the ${role} position at ${company}.`;
  const project = String(profile?.answers?.recentProjectOrAchievement || "").trim();
  const topSkills = info.matched.slice(0, 5).join(", ");
  const links = [profile?.links?.linkedin, profile?.links?.portfolio, profile?.links?.github].filter(Boolean).join(" | ");

  const lines = [
    `Hi ${company} Hiring Team,`,
    ``,
    motivation,
    summary ? `\n${summary}` : "",
    topSkills ? `\nAreas directly aligned with this role: ${topSkills}.` : "",
    project ? `\nRelevant highlight: ${project}` : "",
    profile?.preferences?.workAuthorizationNote && !/Update this with your real/i.test(profile.preferences.workAuthorizationNote)
      ? `\nWork authorization: ${profile.preferences.workAuthorizationNote}`
      : "",
    links ? `\nLinks: ${links}` : "",
    ``,
    `Thank you for your time and consideration.`,
    `Best regards,`,
    name,
    [profile.email, profile.phone].filter((x) => x && !/example\.com|000000/.test(x)).join(" · "),
  ];
  return lines.filter((l, i, arr) => l !== "" || (i > 0 && arr[i - 1] !== "")).join("\n").trim();
}

export const DEFAULT_PROVIDER_ORDER = ["ollama", "openai", "anthropic", "openrouter", "groq", "gemini"];

export const DEFAULT_TASK_TIERS = {
  coverLetter: "fast",
  cv: "strong",
  prep: "strong",
};

export const PROVIDER_MODEL_CATALOG = {
  ollama: {
    label: "Ollama (Local Offline)",
    fast: "llama3.2",
    strong: "qwen2.5-coder:7b",
    presets: ["llama3.2", "qwen2.5-coder:7b", "mistral", "gemma3:4b"],
  },
  openai: {
    label: "OpenAI",
    fast: "gpt-4o-mini",
    strong: "gpt-4o",
    presets: ["gpt-4o-mini", "gpt-4o", "o3-mini"],
  },
  anthropic: {
    label: "Anthropic Claude",
    fast: "claude-3-5-haiku-latest",
    strong: "claude-sonnet-4-20250514",
    presets: ["claude-3-5-haiku-latest", "claude-sonnet-4-20250514"],
  },
  openrouter: {
    label: "OpenRouter",
    fast: "meta-llama/llama-3.3-70b-instruct:free",
    strong: "meta-llama/llama-3.3-70b-instruct:free",
    presets: ["meta-llama/llama-3.3-70b-instruct:free", "google/gemma-3-27b-it:free", "openai/gpt-4o-mini"],
  },
  groq: {
    label: "Groq Free Tier",
    fast: "openai/gpt-oss-20b",
    strong: "openai/gpt-oss-120b",
    presets: ["openai/gpt-oss-20b", "openai/gpt-oss-120b", "qwen/qwen3.8-27b"],
  },
  gemini: {
    label: "Google Gemini",
    fast: "gemini-3.5-flash-lite",
    strong: "gemini-3.8-flash",
    presets: ["gemini-3.5-flash-lite", "gemini-3.8-flash"],
  },
};

function isProviderConfigured(key, env = process.env) {
  if (key === "ollama") return Boolean(env.OLLAMA_URL);
  if (key === "openai") return Boolean(env.OPENAI_API_KEY);
  if (key === "anthropic") return Boolean(env.ANTHROPIC_API_KEY);
  if (key === "openrouter") return Boolean(env.OPENROUTER_API_KEY);
  if (key === "groq") return Boolean(env.GROQ_API_KEY);
  if (key === "gemini") return Boolean(env.GEMINI_API_KEY);
  return false;
}

export function resolveProviderOrder(env = process.env, prefs = null) {
  const valid = new Set(DEFAULT_PROVIDER_ORDER);
  const raw = Array.isArray(prefs?.order) && prefs.order.length
    ? prefs.order
    : String(env.AI_PROVIDER_ORDER || "")
        .split(",")
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean);
  const seen = new Set();
  const ordered = [];
  for (const item of raw) {
    const k = String(item || "").trim().toLowerCase();
    if (valid.has(k) && !seen.has(k)) { seen.add(k); ordered.push(k); }
  }
  for (const k of DEFAULT_PROVIDER_ORDER) {
    if (!seen.has(k)) { seen.add(k); ordered.push(k); }
  }
  return ordered;
}

export function resolveModelForTask(providerKey, task = "coverLetter", env = process.env, prefs = null) {
  const meta = PROVIDER_MODEL_CATALOG[providerKey];
  if (!meta) return "";
  const tier = (prefs?.taskTiers && ["fast", "strong"].includes(prefs.taskTiers[task]))
    ? prefs.taskTiers[task]
    : (DEFAULT_TASK_TIERS[task] || "fast");
  const prefModel = String(prefs?.models?.[providerKey]?.[tier] || "").trim();
  if (prefModel) return prefModel;
  const upper = providerKey.toUpperCase();
  const envTier = String(env[`${upper}_MODEL_${tier.toUpperCase()}`] || "").trim();
  if (envTier) return envTier;
  const envBase = String(env[`${upper}_MODEL`] || "").trim();
  if (envBase) return envBase;
  return meta[tier] || meta.fast;
}

export function listConfiguredAiProviders(env = process.env, prefs = loadAiPreferences(), task = "coverLetter") {
  return resolveProviderOrder(env, prefs)
    .filter((k) => isProviderConfigured(k, env))
    .map((k) => `${k}:${resolveModelForTask(k, task, env, prefs)}`);
}

export async function callAiText(prompt, { task = "coverLetter", env = process.env, prefs = null, fetchImpl = fetch, temperature = 0.35 } = {}) {
  const effectivePrefs = prefs || loadAiPreferences();
  const order = resolveProviderOrder(env, effectivePrefs);
  const attempts = [];

  for (const key of order) {
    if (!isProviderConfigured(key, env)) continue;
    const model = resolveModelForTask(key, task, env, effectivePrefs);
    const id = `${key}:${model}`;
    try {
      let text = "";
      let status = 200;
      if (key === "ollama") {
        const base = env.OLLAMA_URL.replace(/\/$/, "");
        const r = await fetchImpl(`${base}/api/generate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ model, prompt, stream: false }),
          signal: AbortSignal.timeout(25000),
        });
        status = r.status;
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const d = await r.json();
        text = d?.response?.trim() || "";
      } else if (key === "openai" || key === "openrouter" || key === "groq") {
        const url = key === "openai"
          ? `${(env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "")}/chat/completions`
          : key === "openrouter"
            ? "https://openrouter.ai/api/v1/chat/completions"
            : "https://api.groq.com/openai/v1/chat/completions";
        const apiKey = key === "openai" ? env.OPENAI_API_KEY : key === "openrouter" ? env.OPENROUTER_API_KEY : env.GROQ_API_KEY;
        const r = await fetchImpl(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }], temperature }),
          signal: AbortSignal.timeout(key === "groq" ? 20000 : 25000),
        });
        status = r.status;
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const d = await r.json();
        text = d?.choices?.[0]?.message?.content?.trim() || "";
      } else if (key === "anthropic") {
        const r = await fetchImpl("https://api.anthropic.com/v1/messages", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": env.ANTHROPIC_API_KEY,
            "anthropic-version": "2023-06-01",
          },
          body: JSON.stringify({ model, max_tokens: 1200, messages: [{ role: "user", content: prompt }] }),
          signal: AbortSignal.timeout(25000),
        });
        status = r.status;
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const d = await r.json();
        text = (d?.content || []).filter((c) => c.type === "text").map((c) => c.text).join("\n").trim();
      } else if (key === "gemini") {
        const r = await fetchImpl(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
            signal: AbortSignal.timeout(20000),
          },
        );
        status = r.status;
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const d = await r.json();
        text = d?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
      }
      if (text) {
        attempts.push({ provider: id, status: "ok" });
        return { text, provider: id, attempts };
      }
      attempts.push({ provider: id, status: `empty (${status})` });
    } catch (err) {
      attempts.push({ provider: id, status: String(err?.message || "error").slice(0, 40) });
      continue;
    }
  }
  return null;
}

export function extractJsonBlock(raw = "") {
  const cleaned = String(raw || "").replace(/```json\s*/gi, "").replace(/```/g, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(cleaned.slice(start, end + 1)); } catch { return null; }
}

function collectNumbers(text = "") {
  return new Set((String(text || "").match(/\d+(?:[.,]\d+)?%?/g) || []).map((n) => n.replace(/,/g, "")));
}

export function sanitizeTailoredJson(parsed, profile = {}) {
  if (!parsed || typeof parsed !== "object") return { summary: "", experienceBullets: null, rejectedCount: 0 };
  const allowedNums = collectNumbers(JSON.stringify({
    answers: profile.answers || {},
    experience: profile.experience || [],
    preferences: profile.preferences || {},
  }));
  let rejectedCount = 0;
  const isSafeLine = (line) => {
    const s = String(line || "").trim();
    if (!s || s.length > 360) return false;
    for (const num of collectNumbers(s)) {
      if (!allowedNums.has(num)) { rejectedCount += 1; return false; }
    }
    return true;
  };
  const summary = typeof parsed.summary === "string" && isSafeLine(parsed.summary) ? parsed.summary.trim() : "";
  let experienceBullets = null;
  if (Array.isArray(parsed.experienceBullets) && Array.isArray(profile.experience)) {
    experienceBullets = profile.experience.map((exp, idx) => {
      const candidate = parsed.experienceBullets[idx];
      if (!Array.isArray(candidate)) return Array.isArray(exp.bullets) ? exp.bullets : [];
      const kept = candidate.filter(isSafeLine).slice(0, 6);
      return kept.length ? kept : (Array.isArray(exp.bullets) ? exp.bullets : []);
    });
  }
  return { summary, experienceBullets, rejectedCount };
}

async function tryFreeAiDraft(job, profile, match) {
  const prompt = [
    `Write a concise, genuine, first-person job application cover letter (150-220 words).`,
    `Do NOT invent skills, employers, metrics, numbers, or visa facts that are not in the profile below.`,
    `Role: ${job.title || ""} at ${job.company || ""}`,
    `Job excerpt: ${String(job.description || "").slice(0, 1400)}`,
    `Candidate profile JSON: ${JSON.stringify({
      name: profile.fullName,
      summary: profile?.answers?.summary,
      highlight: profile?.answers?.recentProjectOrAchievement,
      stakeholder: profile?.answers?.stakeholderExample,
      matchedKeywords: match.matched,
    })}`,
  ].join("\n\n");
  return callAiText(prompt, { task: "coverLetter" });
}

export function buildFollowUpDraft(job = {}, profile = loadProfile()) {
  const company = job.company || "your team";
  const role = job.title || "this role";
  const name = profile.fullName && !/YOUR FULL NAME/i.test(profile.fullName) ? profile.fullName : "Candidate";
  const applied = job.appliedAt ? new Date(job.appliedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "recently";
  const links = [profile?.links?.linkedin, profile?.links?.portfolio, profile?.links?.github].filter(Boolean).join(" | ");
  return [
    `Hi ${company} Hiring Team,`,
    ``,
    `I hope you're doing well. I wanted to follow up briefly on my application for the ${role} position submitted on ${applied}.`,
    ``,
    `I remain very interested in joining ${company} and would love to hear if there are any updates on next steps or if I can share any additional information.`,
    links ? `\nLinks: ${links}` : "",
    ``,
    `Thank you again for your time.`,
    `Best regards,`,
    name,
    [profile.email, profile.phone].filter((x) => x && !/example\.com|000000/.test(x)).join(" · "),
  ].filter((l, i, arr) => l !== "" || (i > 0 && arr[i - 1] !== "")).join("\n").trim();
}

function escHtml(s = "") {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function buildTailoredCvHtml(job = {}, profile = loadProfile(), match = null, tailoredOverride = null) {
  const info = match || scoreJobMatch(job, profile);
  const name = profile.fullName && !/YOUR FULL NAME/i.test(profile.fullName) ? profile.fullName : "Your Name";
  const contact = [
    profile.location || [profile.city, profile.country].filter(Boolean).join(", "),
    profile.email && !/example\.com/i.test(profile.email) ? profile.email : "",
    profile.phone && !/000000/.test(profile.phone) ? profile.phone : "",
  ].filter(Boolean).map(escHtml).join(" &middot; ");
  const links = [
    profile?.links?.linkedin && !/your-handle/i.test(profile.links.linkedin) ? profile.links.linkedin : "",
    profile?.links?.portfolio || "",
    profile?.links?.github || "",
  ].filter(Boolean).map((u) => `<a href="${escHtml(u)}">${escHtml(u.replace(/^https?:\/\//, ""))}</a>`).join(" &middot; ");

  const summary = String((tailoredOverride && tailoredOverride.summary) || profile?.answers?.summary || "").trim();
  const targetRole = String(job.title || (profile?.preferences?.targetRoles || [])[0] || "").trim();
  const kwList = [...new Set([...info.matched, ...(profile?.preferences?.searchKeywords || []).filter((k) => !/replace with/i.test(k))])].slice(0, 14);
  const expList = Array.isArray(profile.experience) ? profile.experience : [];
  const edu = profile?.preferences?.education || {};
  const highlights = [
    profile?.answers?.recentProjectOrAchievement,
    profile?.answers?.stakeholderExample,
  ].filter((x) => x && !/^describe /i.test(x));

  const expHtml = expList.length
    ? `<section><h2>Experience</h2>${expList.map((e, idx) => {
        const overrideBullets = tailoredOverride?.experienceBullets?.[idx];
        const bullets = Array.isArray(overrideBullets) && overrideBullets.length ? overrideBullets : (Array.isArray(e.bullets) ? e.bullets : []);
        return `<div class="item"><div class="item-head"><strong>${escHtml(e.role || e.title || "")}${e.company ? " &mdash; " + escHtml(e.company) : ""}</strong><span>${escHtml(e.dates || "")}</span></div>${e.location ? `<div class="sub">${escHtml(e.location)}</div>` : ""}${bullets.length ? `<ul>${bullets.map((b) => `<li>${escHtml(b)}</li>`).join("")}</ul>` : ""}</div>`;
      }).join("")}</section>`
    : "";

  const highlightsHtml = highlights.length
    ? `<section><h2>Selected Highlights</h2><ul>${highlights.map((h) => `<li>${escHtml(h)}</li>`).join("")}</ul></section>`
    : "";

  const eduHtml = (edu.university || edu.degree)
    ? `<section><h2>Education</h2><div class="item-head"><strong>${escHtml(edu.degree || "")}${edu.university ? " &mdash; " + escHtml(edu.university) : ""}</strong><span>${escHtml(edu.graduationYear || "")}</span></div></section>`
    : "";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>${escHtml(name)} - ${escHtml(targetRole || "CV")}</title>
<style>
  @page { size: A4; margin: 16mm 16mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "Segoe UI", Arial, Helvetica, sans-serif; color: #1a1f1c; line-height: 1.45; font-size: 10.2pt; }
  header { border-bottom: 2px solid #2b3a34; padding-bottom: 10px; margin-bottom: 14px; }
  h1 { margin: 0; font-size: 20pt; letter-spacing: 0.01em; color: #111815; }
  .target { font-size: 11pt; font-weight: 600; color: #4a5d54; margin-top: 2px; }
  .contact, .links { font-size: 9pt; color: #44504b; margin-top: 4px; }
  .links a { color: #2b5b47; text-decoration: none; }
  section { margin-bottom: 13px; }
  h2 { font-size: 10pt; text-transform: uppercase; letter-spacing: 0.08em; color: #2b3a34; border-bottom: 1px solid #d4dcd8; padding-bottom: 3px; margin: 0 0 7px; }
  p { margin: 0; }
  .tags { font-size: 9.5pt; color: #24302c; }
  .item { margin-bottom: 9px; }
  .item-head { display: flex; justify-content: space-between; gap: 12px; font-size: 10pt; }
  .item-head span { color: #52615b; font-size: 9pt; white-space: nowrap; }
  .sub { font-size: 9pt; color: #52615b; margin: 1px 0 3px; }
  ul { margin: 4px 0 0 16px; padding: 0; }
  li { margin-bottom: 3px; }
</style>
</head>
<body>
  <header>
    <h1>${escHtml(name)}</h1>
    ${targetRole ? `<div class="target">${escHtml(targetRole)}${job.company ? ` &middot; Tailored for ${escHtml(job.company)}` : ""}</div>` : ""}
    ${contact ? `<div class="contact">${contact}</div>` : ""}
    ${links ? `<div class="links">${links}</div>` : ""}
  </header>
  ${summary && !/^write a /i.test(summary) ? `<section><h2>Summary</h2><p>${escHtml(summary)}</p></section>` : ""}
  ${kwList.length ? `<section><h2>Relevant Skills &amp; Keywords</h2><p class="tags">${kwList.map(escHtml).join(" &middot; ")}</p></section>` : ""}
  ${expHtml}
  ${highlightsHtml}
  ${eduHtml}
</body>
</html>`;
}

export async function generateTailoredCvPdf(job = {}, profile = loadProfile(), { useAi = true } = {}) {
  loadEnvLocal();
  ensureDirs();
  const match = scoreJobMatch(job, profile);
  let tailoredOverride = null;
  let aiProvider = "local-deterministic";
  if (useAi && listConfiguredAiProviders().length) {
    const prompt = [
      `Return ONLY strict JSON (no markdown) with keys "summary" (string, 2-3 sentences tailored to the job) and "experienceBullets" (array of string arrays matching the exact number of experience entries).`,
      `STRICT RULES: NEVER invent skills, employers, titles, dates, metrics, or numbers not present in the source profile JSON below. Only reorder, tighten, and emphasize relevant real facts.`,
      `Role: ${job.title || ""} at ${job.company || ""}`,
      `Job excerpt: ${String(job.description || "").slice(0, 1400)}`,
      `Source profile: ${JSON.stringify({ summary: profile?.answers?.summary || "", experience: profile.experience || [], matchedKeywords: match.matched })}`,
    ].join("\n\n");
    const aiRes = await callAiText(prompt, { task: "cv" });
    if (aiRes) {
      const safe = sanitizeTailoredJson(extractJsonBlock(aiRes.text), profile);
      if (safe.summary || safe.experienceBullets) {
        tailoredOverride = safe;
        aiProvider = aiRes.provider;
      }
    }
  }
  const html = buildTailoredCvHtml(job, profile, match, tailoredOverride);
  const safeComp = normalizeCompany(job.company || "company").slice(0, 24) || "company";
  const safeRole = normalizeCompany(job.title || "role").slice(0, 28) || "role";
  const fileName = `${safeComp}_${safeRole}.pdf`;
  const outPath = path.join(TAILORED_DIR, fileName);

  const { chromium } = await import("playwright");
  let browser;
  for (const channel of ["chrome", "msedge", undefined]) {
    try {
      browser = await chromium.launch({ headless: true, ...(channel ? { channel } : {}) });
      break;
    } catch {}
  }
  if (!browser) throw new Error("Playwright browser unavailable. Run: npx playwright install chromium");
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    await page.pdf({ path: outPath, format: "A4", printBackground: true });
    return { ok: true, fileName, outPath, match, provider: aiProvider, rejectedHallucinations: tailoredOverride?.rejectedCount || 0 };
  } finally {
    await browser.close();
  }
}

export function buildDeterministicPrep(job = {}, profile = loadProfile(), match = null) {
  const info = match || scoreJobMatch(job, profile);
  const company = job.company || "this company";
  const role = job.title || "this role";
  const ans = profile?.answers || {};
  return {
    provider: "local-deterministic",
    screeningAnswers: [
      { question: `Why are you interested in the ${role} role at ${company}?`, answer: String(ans.motivation || `Interested in applying my experience to ${role} at ${company}.`).replace(/\{company\}/gi, company).replace(/\{role\}/gi, role) },
      { question: "Tell us about a recent achievement or problem you solved.", answer: String(ans.recentProjectOrAchievement || ans.summary || "Add your recentProjectOrAchievement in My Profile.") },
      { question: "Describe working with stakeholders, clients, or colleagues.", answer: String(ans.stakeholderExample || "Add your stakeholderExample in My Profile.") },
    ],
    interviewPrep: [
      `Highlight direct matches: ${info.matched.slice(0, 6).join(", ") || "add searchKeywords in My Profile"}.`,
      info.missing.length ? `Prepare honest talking points for gaps: ${info.missing.slice(0, 5).join(", ")}.` : "Strong keyword alignment — prepare 2 concrete stories.",
      `Prepare 2 questions about team priorities and success metrics for the first 90 days at ${company}.`,
    ],
  };
}

export async function generateInterviewPrep(job = {}, profile = loadProfile(), { useAi = true } = {}) {
  loadEnvLocal();
  const match = scoreJobMatch(job, profile);
  if (useAi && listConfiguredAiProviders().length) {
    const prompt = [
      `Return ONLY strict JSON (no markdown) with keys "screeningAnswers" (array of 3 {question, answer} tailored first-person objects) and "interviewPrep" (array of 4 concise bullet strings).`,
      `STRICT RULES: Use only facts from the profile below. Never invent metrics, employers, degrees, or visas.`,
      `Role: ${job.title || ""} at ${job.company || ""}`,
      `Job excerpt: ${String(job.description || "").slice(0, 1400)}`,
      `Profile: ${JSON.stringify({ summary: profile?.answers?.summary, achievement: profile?.answers?.recentProjectOrAchievement, stakeholder: profile?.answers?.stakeholderExample, motivation: profile?.answers?.motivation, matched: match.matched, missing: match.missing })}`,
    ].join("\n\n");
    const aiRes = await callAiText(prompt, { task: "prep" });
    const parsed = aiRes ? extractJsonBlock(aiRes.text) : null;
    if (parsed && Array.isArray(parsed.screeningAnswers) && Array.isArray(parsed.interviewPrep)) {
      return {
        provider: aiRes.provider,
        screeningAnswers: parsed.screeningAnswers.slice(0, 5).map((x) => ({ question: String(x.question || ""), answer: String(x.answer || "") })),
        interviewPrep: parsed.interviewPrep.slice(0, 6).map((x) => String(x || "")),
      };
    }
  }
  return buildDeterministicPrep(job, profile, match);
}

export async function tailorForJob(job, { useAi = true } = {}) {
  loadEnvLocal();
  const profile = loadProfile();
  const match = scoreJobMatch(job, profile);
  if (useAi && listConfiguredAiProviders().length) {
    const ai = await tryFreeAiDraft(job, profile, match);
    if (ai) return { ...match, coverLetter: ai.text, provider: ai.provider };
  }
  return {
    ...match,
    coverLetter: buildDeterministicDraft(job, profile, match),
    provider: "local-deterministic",
  };
}

if (process.argv[1] === __filename) {
  const args = process.argv.slice(2);
  const get = (flag) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : "";
  };
  tailorForJob({ company: get("--company") || "Example Co", title: get("--title") || "Role", description: get("--jd") || "" })
    .then((r) => console.log(JSON.stringify(r, null, 2)))
    .catch((err) => { console.error(err.message); process.exit(1); });
}
