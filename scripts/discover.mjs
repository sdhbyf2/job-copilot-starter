/**
 * Job Copilot Starter — https://github.com/sdhbyf2/job-copilot-starter
 * @author @sdhbyf2
 * @license MIT
 */
import { fileURLToPath } from "node:url";
import { loadEnvLocal, loadProfile, loadTracker, saveTracker, normalizeCompany, stripHtml } from "./copilot-helpers.mjs";
import { scoreJobMatch } from "./tailor.mjs";

const __filename = fileURLToPath(import.meta.url);

function matchesFilters(item, keywords, excludes) {
  const hay = `${item.title} ${item.company} ${item.description || ""}`.toLowerCase();
  if (excludes.some((x) => x && hay.includes(x.toLowerCase()))) return false;
  if (!keywords.length) return true;
  return keywords.some((k) => k && hay.includes(k.toLowerCase()));
}

async function fetchJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function discoverJobs({ fetchImpl = fetchJson } = {}) {
  loadEnvLocal();
  const profile = loadProfile();
  const keywords = (profile?.preferences?.searchKeywords || []).filter((k) => k && !/replace with/i.test(k));
  const excludes = (profile?.preferences?.excludeKeywords || []).filter(Boolean);
  const atsBoards = Array.isArray(profile?.preferences?.atsBoards) ? profile.preferences.atsBoards : [];
  const location = profile?.preferences?.searchLocation || "United Kingdom";
  const maxPerRun = Math.max(5, Number(process.env.JOB_MAX_PER_RUN || 25));

  if (!keywords.length) {
    return {
      ok: false,
      error: "Add your own searchKeywords in config/profile.json (or via the My Profile tab) before running Discovery.",
    };
  }

  const candidates = [];
  const sourceStatus = [];

  // 1) Remotive (public, no login)
  for (const kw of keywords.slice(0, 3)) {
    try {
      const data = await fetchImpl(`https://remotive.com/api/remote-jobs?search=${encodeURIComponent(kw)}&limit=15`);
      const items = (data?.jobs || []).map((j) => ({
        company: j.company_name || "Unknown",
        title: j.title || "Untitled",
        location: j.candidate_required_location || "Remote",
        portal: "Remotive",
        applyUrl: j.url || "",
        postedAt: j.publication_date ? new Date(j.publication_date).toISOString() : new Date().toISOString(),
        description: stripHtml(j.description || "").slice(0, 2000),
      }));
      candidates.push(...items);
      sourceStatus.push({ source: `Remotive (${kw})`, found: items.length });
    } catch (err) {
      sourceStatus.push({ source: `Remotive (${kw})`, error: err.message });
    }
  }

  // 2) Arbeitnow (public, no login)
  try {
    const data = await fetchImpl("https://www.arbeitnow.com/api/job-board-api");
    const items = (data?.data || []).map((j) => ({
      company: j.company_name || "Unknown",
      title: j.title || "Untitled",
      location: j.location || location,
      portal: "Arbeitnow",
      applyUrl: j.url || "",
      postedAt: j.created_at ? new Date(j.created_at * 1000).toISOString() : new Date().toISOString(),
      description: stripHtml(j.description || "").slice(0, 2000),
    }));
    candidates.push(...items);
    sourceStatus.push({ source: "Arbeitnow", found: items.length });
  } catch (err) {
    sourceStatus.push({ source: "Arbeitnow", error: err.message });
  }

  // 3) Himalayas (public, no login)
  try {
    const data = await fetchImpl("https://himalayas.app/jobs/api?limit=30");
    const items = (data?.jobs || []).map((j) => ({
      company: j.companyName || "Unknown",
      title: j.title || "Untitled",
      location: Array.isArray(j.locationRestrictions) && j.locationRestrictions.length ? j.locationRestrictions.join(", ") : "Remote",
      portal: "Himalayas",
      applyUrl: j.applicationLink || j.guid || "",
      postedAt: j.pubDate ? new Date(j.pubDate * 1000).toISOString() : new Date().toISOString(),
      description: stripHtml(j.description || j.excerpt || "").slice(0, 2000),
    }));
    candidates.push(...items);
    sourceStatus.push({ source: "Himalayas", found: items.length });
  } catch (err) {
    sourceStatus.push({ source: "Himalayas", error: err.message });
  }

  // 4) Optional user-configured public ATS boards (Greenhouse, Ashby, Lever)
  for (const board of atsBoards) {
    const type = String(board?.type || "").toLowerCase();
    const slug = String(board?.slug || "").trim();
    const name = String(board?.company || slug).trim();
    if (!slug) continue;
    try {
      if (type === "greenhouse") {
        const d = await fetchImpl(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs?content=true`);
        const items = (d?.jobs || []).map((j) => ({
          company: name,
          title: j.title || "Untitled",
          location: j.location?.name || location,
          portal: "Greenhouse",
          applyUrl: j.absolute_url || "",
          postedAt: j.updated_at ? new Date(j.updated_at).toISOString() : new Date().toISOString(),
          description: stripHtml(j.content || "").slice(0, 2000),
        }));
        candidates.push(...items);
        sourceStatus.push({ source: `Greenhouse:${slug}`, found: items.length });
      } else if (type === "ashby") {
        const d = await fetchImpl(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}`);
        const items = (d?.jobs || []).map((j) => ({
          company: name,
          title: j.title || "Untitled",
          location: j.location || location,
          portal: "Ashby",
          applyUrl: j.jobUrl || "",
          postedAt: j.publishedAt ? new Date(j.publishedAt).toISOString() : new Date().toISOString(),
          description: stripHtml(j.descriptionPlain || j.descriptionHtml || "").slice(0, 2000),
        }));
        candidates.push(...items);
        sourceStatus.push({ source: `Ashby:${slug}`, found: items.length });
      } else if (type === "lever") {
        const d = await fetchImpl(`https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`);
        const items = (Array.isArray(d) ? d : []).map((j) => ({
          company: name,
          title: j.text || "Untitled",
          location: j.categories?.location || location,
          portal: "Lever",
          applyUrl: j.hostedUrl || j.applyUrl || "",
          postedAt: j.createdAt ? new Date(j.createdAt).toISOString() : new Date().toISOString(),
          description: stripHtml(j.descriptionPlain || j.description || "").slice(0, 2000),
        }));
        candidates.push(...items);
        sourceStatus.push({ source: `Lever:${slug}`, found: items.length });
      }
    } catch (err) {
      sourceStatus.push({ source: `${type}:${slug}`, error: err.message });
    }
  }

  const existing = loadTracker();
  const seenKeys = new Set(existing.map((j) => `${normalizeCompany(j.company)}::${normalizeCompany(j.title)}`));
  const added = [];

  for (const item of candidates) {
    if (added.length >= maxPerRun) break;
    if (!item.applyUrl || !matchesFilters(item, keywords, excludes)) continue;
    const key = `${normalizeCompany(item.company)}::${normalizeCompany(item.title)}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    const match = scoreJobMatch(item, profile);
    const entry = {
      id: `${normalizeCompany(item.company).slice(0, 18) || "job"}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      ...item,
      status: "Ready to Apply",
      matchScore: match.score,
      matchedKeywords: match.matched,
      missingKeywords: match.missing,
      createdAt: new Date().toISOString(),
      appliedAt: null,
    };
    existing.unshift(entry);
    added.push(entry);
  }

  saveTracker(existing);
  return { ok: true, scannedCount: candidates.length, addedCount: added.length, sources: sourceStatus };
}

if (process.argv[1] === __filename) {
  discoverJobs()
    .then((r) => console.log(JSON.stringify(r, null, 2)))
    .catch((err) => { console.error(err.message); process.exit(1); });
}
