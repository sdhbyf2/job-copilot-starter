/**
 * Local JobAgent — https://github.com/sdhbyf2/local-jobagent
 * @author @sdhbyf2
 * @license MIT
 */
import { fileURLToPath } from "node:url";
import { loadEnvLocal, loadProfile, loadTracker, saveTracker, normalizeCompany, stripHtml } from "./copilot-helpers.mjs";
import { scoreJobMatch } from "./tailor.mjs";

const __filename = fileURLToPath(import.meta.url);
const UA = "Mozilla/5.0 (compatible; LocalJobAgent/1.3; +https://github.com/sdhbyf2/local-jobagent)";

const UK_LOC_RE = /\b(?:uk|united kingdom|england|scotland|wales|northern ireland|britain|gb|london|birmingham|manchester|leeds|glasgow|liverpool|bristol|sheffield|edinburgh|cardiff|belfast|nottingham|newcastle|leicester|coventry|bradford|southampton|portsmouth|brighton|reading|oxford|cambridge|york|derby|luton|milton keynes|northampton|norwich|plymouth|swansea|aberdeen|dundee|stoke|wolverhampton|sunderland)\b/i;
const CARE_NHS_RE = /\b(?:care|carer|healthcare|health|nurse|nursing|support worker|porter|cleaner|cleaning|catering|kitchen|chef|cook|maintenance|electrician|plumber|admin|reception|hospital|nhs|domestic|driver|assistant|technician)\b/i;

function matchesFilters(item, keywords, excludes) {
  const hay = `${item.title} ${item.company} ${item.location || ""} ${item.description || ""}`.toLowerCase();
  if (excludes.some((x) => x && hay.includes(x.toLowerCase()))) return false;
  if (!keywords.length) return true;
  return keywords.some((k) => {
    const kw = String(k || "").trim().toLowerCase();
    if (!kw) return false;
    if (hay.includes(kw)) return true;
    const words = kw.split(/\s+/).filter((w) => w.length >= 3);
    return words.length > 1 && words.every((w) => hay.includes(w));
  });
}

async function fetchJson(url, headers = {}) {
  const res = await fetch(url, { headers: { "User-Agent": UA, ...headers }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fetchText(url, headers = {}) {
  const res = await fetch(url, { headers: { "User-Agent": UA, ...headers }, signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

export function slugifyQuery(text = "") {
  return String(text || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export function extractUkCity(location = "") {
  const clean = String(location || "").replace(/\b(?:uk|united kingdom|england|scotland|wales|northern ireland|remote|hybrid|on-?site|gb)\b/gi, "").replace(/[,/|]+/g, " ").trim();
  const first = clean.split(/\s+/).filter(Boolean).slice(0, 2).join(" ");
  return first.length >= 3 ? first : "";
}

export function isUkSearch(location = "", env = process.env) {
  if (String(env.ENABLE_UK_FEEDS || "").toLowerCase() === "true") return true;
  const loc = String(location || "").trim();
  if (!loc) return true;
  return UK_LOC_RE.test(loc);
}

export function parseReedNextData(html = "", fallbackLocation = "United Kingdom") {
  const m = String(html || "").match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return [];
  let nd;
  try { nd = JSON.parse(m[1]); } catch { return []; }
  const raw = nd?.props?.pageProps?.searchResults?.jobs
    || nd?.props?.pageProps?.data?.searchResults?.jobs
    || [];
  return raw.map((entry) => {
    const d = entry?.jobDetail || entry || {};
    const rel = String(entry?.url || "").trim();
    const applyUrl = rel.startsWith("http")
      ? rel
      : rel.startsWith("/")
        ? `https://www.reed.co.uk${rel}`
        : (d.jobId ? `https://www.reed.co.uk/jobs/job/${d.jobId}` : "");
    const sal = d.salaryFrom || d.salaryTo
      ? [d.salaryFrom, d.salaryTo].filter(Boolean).join(" - ")
      : "";
    return {
      company: String(entry?.profileName || d.ouName || "Employer").trim(),
      title: String(d.jobTitle || entry?.jobTitle || "Untitled").trim(),
      location: String(d.displayLocationName || d.countyLocation || fallbackLocation).trim(),
      salary: sal,
      portal: "Reed",
      applyUrl,
      postedAt: d.dateCreated ? new Date(d.dateCreated).toISOString() : new Date().toISOString(),
      description: stripHtml(d.jobDescriptionSnippet || "").slice(0, 2000),
    };
  }).filter((x) => x.applyUrl && x.title);
}

export function parseNhsJobsHtml(html = "", fallbackLocation = "United Kingdom") {
  const blocks = String(html || "").split('data-test="search-result"').slice(1);
  const out = [];
  for (const b of blocks) {
    const linkMatch = b.match(/href="(\/candidate\/jobadvert\/[^"?#]+)[^"]*"[^>]*data-test="search-result-job-title"[^>]*>([\s\S]*?)<\/a>/i)
      || b.match(/data-test="search-result-job-title"[^>]*href="(\/candidate\/jobadvert\/[^"?#]+)[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
    if (!linkMatch) continue;
    const applyUrl = `https://www.jobs.nhs.uk${linkMatch[1]}`;
    const title = stripHtml(linkMatch[2]);
    const locBlock = b.match(/data-test="search-result-location"[^>]*>([\s\S]*?)<\/div>/i)?.[1] || "";
    const trustAndLoc = locBlock.match(/<h3[^>]*>([\s\S]*?)(?:<\/h3>|<div[^>]*class="[^"]*location[^"]*"[^>]*>)([\s\S]*)$/i);
    const company = trustAndLoc
      ? stripHtml(trustAndLoc[1]).trim()
      : "NHS Trust";
    const locText = (trustAndLoc ? stripHtml(trustAndLoc[2]) : stripHtml(locBlock.replace(/<h3[\s\S]*?<\/h3>/i, ""))).trim() || fallbackLocation;
    const salText = stripHtml(b.match(/data-test="search-result-salary"[^>]*>([\s\S]*?)<\/li>/i)?.[1] || b.match(/Salary:[\s\S]{0,120}/i)?.[0] || "").slice(0, 80);
    const postedRaw = stripHtml(b.match(/Date posted:[^<]+/i)?.[0] || "").replace(/^Date posted:\s*/i, "");
    const postedDate = postedRaw ? new Date(postedRaw) : null;
    out.push({
      company: company || "NHS Trust",
      title: title || "NHS Role",
      location: locText,
      salary: salText.replace(/^Salary:\s*/i, "").trim(),
      portal: "NHS Jobs",
      applyUrl,
      postedAt: postedDate && !Number.isNaN(postedDate.getTime()) ? postedDate.toISOString() : new Date().toISOString(),
      description: stripHtml(`${title} at ${company} (${locText}). ${salText}`).slice(0, 1200),
    });
  }
  return out;
}

export function parseRssOrAtom(xml = "", portalLabel = "RSS Feed", fallbackLocation = "Local / Remote") {
  const s = String(xml || "");
  const isAtom = /<entry[\s>]/i.test(s);
  const chunks = s.split(isAtom ? /<entry[\s>]/i : /<item[\s>]/i).slice(1);
  const pickTag = (chunk, tag) => {
    const m = chunk.match(new RegExp(`<${tag}[^>]*>(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([\\s\\S]*?))<\\/${tag}>`, "i"));
    return stripHtml(m ? (m[1] ?? m[2] ?? "") : "");
  };
  const out = [];
  for (const ch of chunks) {
    const title = pickTag(ch, "title");
    let link = "";
    if (isAtom) {
      link = ch.match(/<link[^>]*href="([^"]+)"/i)?.[1] || pickTag(ch, "id");
    } else {
      link = pickTag(ch, "link") || pickTag(ch, "guid");
    }
    if (!title || !/^https?:\/\//i.test(link)) continue;
    const desc = pickTag(ch, isAtom ? "summary" : "description") || pickTag(ch, "content");
    const pub = pickTag(ch, isAtom ? "updated" : "pubDate") || pickTag(ch, "published");
    const d = pub ? new Date(pub) : null;
    const parts = title.split(/\s+[-–|]\s+/);
    const company = parts.length > 1 ? parts[parts.length - 1].slice(0, 60) : (pickTag(ch, "author") || portalLabel);
    out.push({
      company: company || portalLabel,
      title,
      location: fallbackLocation,
      portal: portalLabel,
      applyUrl: link.replace(/&amp;/g, "&"),
      postedAt: d && !Number.isNaN(d.getTime()) ? d.toISOString() : new Date().toISOString(),
      description: desc.slice(0, 2000),
    });
  }
  return out;
}

export async function discoverJobs({ fetchImpl = fetchJson, fetchTextImpl = fetchText, env = process.env } = {}) {
  loadEnvLocal();
  const profile = loadProfile();
  const keywords = (profile?.preferences?.searchKeywords || []).filter((k) => k && !/replace with/i.test(k));
  const excludes = (profile?.preferences?.excludeKeywords || []).filter(Boolean);
  const atsBoards = Array.isArray(profile?.preferences?.atsBoards) ? profile.preferences.atsBoards : [];
  const profileRss = Array.isArray(profile?.preferences?.rssFeeds) ? profile.preferences.rssFeeds : [];
  const envRss = String(env.CUSTOM_RSS_FEEDS || "").split(",").map((x) => x.trim()).filter((x) => /^https?:\/\//i.test(x));
  const rssFeeds = [...new Set([...profileRss, ...envRss])];
  const location = profile?.preferences?.searchLocation || "United Kingdom";
  const ukCity = extractUkCity(location);
  const ukEnabled = isUkSearch(location, env);
  const maxPerRun = Math.max(5, Number(env.JOB_MAX_PER_RUN || 25));

  if (!keywords.length) {
    return {
      ok: false,
      error: "Add your own searchKeywords in config/profile.json (or via the My Profile tab) before running Discovery.",
    };
  }

  const buckets = [];
  const sourceStatus = [];
  const pushBucket = (label, items) => {
    buckets.push(items);
    sourceStatus.push({ source: label, found: items.length });
  };

  // 1) Adzuna Official Free-Tier API (Global — covers blue-collar, trades, driving, warehouse, retail, hospitality, care, white-collar)
  if (env.ADZUNA_APP_ID && env.ADZUNA_APP_KEY) {
    const country = String(env.ADZUNA_COUNTRY || "gb").toLowerCase();
    for (const kw of keywords.slice(0, 3)) {
      try {
        const q = new URLSearchParams({
          app_id: env.ADZUNA_APP_ID,
          app_key: env.ADZUNA_APP_KEY,
          results_per_page: "20",
          what: kw,
          ...(ukCity || location ? { where: ukCity || location } : {}),
        });
        const data = await fetchImpl(`https://api.adzuna.com/v1/api/jobs/${encodeURIComponent(country)}/search/1?${q}`);
        const items = (data?.results || []).map((j) => ({
          company: j.company?.display_name || "Employer",
          title: j.title || "Untitled",
          location: j.location?.display_name || location,
          salary: (j.salary_min || j.salary_max) ? [j.salary_min, j.salary_max].filter(Boolean).map((n) => Math.round(n)).join(" - ") : "",
          portal: "Adzuna",
          applyUrl: j.redirect_url || "",
          postedAt: j.created ? new Date(j.created).toISOString() : new Date().toISOString(),
          description: stripHtml(j.description || "").slice(0, 2000),
        })).filter((x) => x.applyUrl);
        pushBucket(`Adzuna (${kw})`, items);
      } catch (err) {
        sourceStatus.push({ source: `Adzuna (${kw})`, error: err.message });
      }
    }
  }

  // 2) Reed UK (official API if REED_API_KEY set; otherwise zero-key public Reed search — great for trades, warehouse, driving, retail, hospitality & care!)
  if (env.REED_API_KEY) {
    const auth = `Basic ${Buffer.from(`${env.REED_API_KEY}:`).toString("base64")}`;
    for (const kw of keywords.slice(0, 3)) {
      try {
        const q = new URLSearchParams({ keywords: kw, resultsToTake: "20", ...(ukCity ? { locationName: ukCity } : {}) });
        const data = await fetchImpl(`https://www.reed.co.uk/api/1.0/search?${q}`, { Authorization: auth });
        const items = (data?.results || []).map((j) => ({
          company: j.employerName || "Employer",
          title: j.jobTitle || "Untitled",
          location: j.locationName || location,
          salary: (j.minimumSalary || j.maximumSalary) ? [j.minimumSalary, j.maximumSalary].filter(Boolean).join(" - ") : "",
          portal: "Reed",
          applyUrl: j.jobUrl || "",
          postedAt: j.date ? new Date(j.date).toISOString() : new Date().toISOString(),
          description: stripHtml(j.jobDescription || "").slice(0, 2000),
        })).filter((x) => x.applyUrl);
        pushBucket(`Reed API (${kw})`, items);
      } catch (err) {
        sourceStatus.push({ source: `Reed API (${kw})`, error: err.message });
      }
    }
  } else if (ukEnabled) {
    for (const kw of keywords.slice(0, 3)) {
      const kwSlug = slugifyQuery(kw);
      if (!kwSlug) continue;
      const citySlug = slugifyQuery(ukCity);
      const url = citySlug
        ? `https://www.reed.co.uk/jobs/${kwSlug}-jobs-in-${citySlug}`
        : `https://www.reed.co.uk/jobs/${kwSlug}-jobs`;
      try {
        const html = await fetchTextImpl(url);
        const items = parseReedNextData(html, location);
        pushBucket(`Reed (${kw}${ukCity ? `, ${ukCity}` : ""})`, items);
      } catch (err) {
        sourceStatus.push({ source: `Reed (${kw})`, error: err.message });
      }
    }
  }

  // 3) NHS Jobs UK (zero-key public search — care assistants, porters, cleaners, catering, maintenance, drivers, healthcare, admin)
  if (ukEnabled) {
    const nhsKws = keywords.filter((k) => CARE_NHS_RE.test(k)).slice(0, 2);
    for (const kw of nhsKws) {
      try {
        const q = new URLSearchParams({ keyword: kw, language: "en", sort: "publicationDateDesc", ...(ukCity ? { location: ukCity } : {}) });
        const html = await fetchTextImpl(`https://www.jobs.nhs.uk/candidate/search/results?${q}`);
        const items = parseNhsJobsHtml(html, location);
        pushBucket(`NHS Jobs (${kw})`, items);
      } catch (err) {
        sourceStatus.push({ source: `NHS Jobs (${kw})`, error: err.message });
      }
    }
  }

  // 4) Custom RSS / Atom feeds (Google Alerts RSS, local council feeds, supermarket feeds, any country/profession)
  for (const feedUrl of rssFeeds.slice(0, 6)) {
    const hostLabel = (() => { try { return new URL(feedUrl).hostname.replace(/^www\./, ""); } catch { return "RSS Feed"; } })();
    try {
      const xml = await fetchTextImpl(feedUrl);
      const items = parseRssOrAtom(xml, hostLabel, location);
      pushBucket(`RSS (${hostLabel})`, items);
    } catch (err) {
      sourceStatus.push({ source: `RSS (${hostLabel})`, error: err.message });
    }
  }

  // 5) Remotive (public remote board, no login)
  for (const kw of keywords.slice(0, 2)) {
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
      pushBucket(`Remotive (${kw})`, items);
    } catch (err) {
      sourceStatus.push({ source: `Remotive (${kw})`, error: err.message });
    }
  }

  // 6) Arbeitnow (public board, no login — European & remote)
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
    pushBucket("Arbeitnow", items);
  } catch (err) {
    sourceStatus.push({ source: "Arbeitnow", error: err.message });
  }

  // 7) Himalayas (public remote board, no login)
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
    pushBucket("Himalayas", items);
  } catch (err) {
    sourceStatus.push({ source: "Himalayas", error: err.message });
  }

  // 8) Optional user-configured public ATS boards (Greenhouse, Ashby, Lever)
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
        pushBucket(`Greenhouse:${slug}`, items);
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
        pushBucket(`Ashby:${slug}`, items);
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
        pushBucket(`Lever:${slug}`, items);
      }
    } catch (err) {
      sourceStatus.push({ source: `${type}:${slug}`, error: err.message });
    }
  }

  // Round-robin across sources so local/blue-collar boards and remote boards share slots fairly
  const interleaved = [];
  const maxLen = Math.max(0, ...buckets.map((b) => b.length));
  for (let i = 0; i < maxLen; i++) {
    for (const b of buckets) {
      if (i < b.length) interleaved.push(b[i]);
    }
  }

  const existing = loadTracker();
  const seenKeys = new Set(existing.map((j) => `${normalizeCompany(j.company)}::${normalizeCompany(j.title)}`));
  const added = [];

  for (const item of interleaved) {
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
  return { ok: true, scannedCount: interleaved.length, addedCount: added.length, sources: sourceStatus };
}

if (process.argv[1] === __filename) {
  discoverJobs()
    .then((r) => console.log(JSON.stringify(r, null, 2)))
    .catch((err) => { console.error(err.message); process.exit(1); });
}
