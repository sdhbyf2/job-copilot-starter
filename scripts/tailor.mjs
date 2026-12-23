/**
 * Job Copilot Starter — https://github.com/sdhbyf2/job-copilot-starter
 * @author @sdhbyf2
 * @license MIT
 */
import { fileURLToPath } from "node:url";
import { loadEnvLocal, loadProfile } from "./copilot-helpers.mjs";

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

async function tryFreeAiDraft(job, profile, match) {
  const prompt = [
    `Write a concise, genuine, first-person job application cover letter (150-220 words).`,
    `Do NOT invent skills, employers, metrics, or visa facts that are not in the profile below.`,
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

  // 1) Local Ollama (100% free & offline)
  if (process.env.OLLAMA_URL) {
    const base = process.env.OLLAMA_URL.replace(/\/$/, "");
    const model = process.env.OLLAMA_MODEL || "llama3.2";
    const r = await fetch(`${base}/api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model, prompt, stream: false }),
      signal: AbortSignal.timeout(25000),
    });
    if (r.ok) {
      const d = await r.json();
      if (d?.response?.trim()) return { text: d.response.trim(), provider: `ollama:${model}` };
    }
  }

  // 2) Groq free tier (verify active IDs at https://console.groq.com/docs/models)
  if (process.env.GROQ_API_KEY) {
    const model = process.env.GROQ_MODEL || "openai/gpt-oss-20b";
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
      body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }], temperature: 0.4 }),
      signal: AbortSignal.timeout(20000),
    });
    if (r.ok) {
      const d = await r.json();
      const text = d?.choices?.[0]?.message?.content?.trim();
      if (text) return { text, provider: `groq:${model}` };
    }
  }

  // 3) Gemini free tier (verify active Flash ID at https://aistudio.google.com)
  if (process.env.GEMINI_API_KEY) {
    const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        signal: AbortSignal.timeout(20000),
      },
    );
    if (r.ok) {
      const d = await r.json();
      const text = d?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (text) return { text, provider: `gemini:${model}` };
    }
  }

  return null;
}

export async function tailorForJob(job, { useAi = true } = {}) {
  loadEnvLocal();
  const profile = loadProfile();
  const match = scoreJobMatch(job, profile);
  if (useAi && (process.env.OLLAMA_URL || process.env.GROQ_API_KEY || process.env.GEMINI_API_KEY)) {
    try {
      const ai = await tryFreeAiDraft(job, profile, match);
      if (ai) return { ...match, coverLetter: ai.text, provider: ai.provider };
    } catch {
      // Automatically fall back to deterministic $0 draft on timeout / 429 / offline
    }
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
