/**
 * Job Copilot Starter — https://github.com/sdhbyf2/job-copilot-starter
 * @author @sdhbyf2
 * @license MIT
 */
import { fileURLToPath } from "node:url";
import { loadEnvLocal, loadProfile, loadTracker, saveTracker, normalizeCompany, stripHtml } from "./copilot-helpers.mjs";

const __filename = fileURLToPath(import.meta.url);

export async function discoverJobs() {
  loadEnvLocal();
  const profile = loadProfile();
  const keywords = (profile?.preferences?.searchKeywords || []).filter((k) => k && !/replace with/i.test(k));
  const location = profile?.preferences?.searchLocation || "United Kingdom";
  const excludes = (profile?.preferences?.excludeKeywords || []).map((x) => x.toLowerCase()).filter(Boolean);
  const maxPerRun = Math.max(1, Number(process.env.JOB_MAX_PER_RUN || 25));

  if (!keywords.length) {
    return {
      ok: false,
      addedCount: 0,
      error: "Add your own searchKeywords in config/profile.json before running discovery.",
    };
  }

  const jobs = loadTracker();
  const existingKeys = new Set(jobs.map((j) => `${normalizeCompany(j.company)}|${String(j.title || "").toLowerCase().trim()}`));
  const existingUrls = new Set(jobs.map((j) => String(j.applyUrl || "").split("?")[0].toLowerCase()).filter(Boolean));
  const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";

  const added = [];
  for (const kw of keywords) {
    if (added.length >= maxPerRun) break;
    const url = `https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=${encodeURIComponent(kw)}&location=${encodeURIComponent(location)}&f_TPR=r604800&start=0`;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10000), headers: { "User-Agent": ua } });
      if (!res.ok) continue;
      const html = await res.text();
      for (const card of html.split("</li>")) {
        if (added.length >= maxPerRun) break;
        const urlMatch = card.match(/href="(https:\/\/(?:[a-z]{2}\.|www\.)?linkedin\.com\/jobs\/view\/[^"?]+)/i);
        const titleMatch = card.match(/base-search-card__title[^>]*>([\s\S]*?)<\/h3>/i);
        const compMatch = card.match(/base-search-card__subtitle[^>]*>([\s\S]*?)<\/h4>/i);
        const locMatch = card.match(/job-search-card__location[^>]*>([\s\S]*?)<\/span>/i);
        const timeMatch = card.match(/datetime="(\d{4}-\d{2}-\d{2})"/i);
        if (!urlMatch || !titleMatch || !compMatch) continue;

        const applyUrl = urlMatch[1].trim();
        const title = stripHtml(titleMatch[1]);
        const company = stripHtml(compMatch[1]);
        const loc = locMatch ? stripHtml(locMatch[1]) : location;
        if (excludes.some((ex) => `${title} ${company}`.toLowerCase().includes(ex))) continue;

        const key = `${normalizeCompany(company)}|${title.toLowerCase().trim()}`;
        const urlKey = applyUrl.split("?")[0].toLowerCase();
        if (existingKeys.has(key) || existingUrls.has(urlKey)) continue;

        const entry = {
          id: `${normalizeCompany(company) || "role"}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
          company,
          title,
          location: loc,
          portal: "LinkedIn Jobs",
          status: "Ready to Apply",
          applyUrl,
          postedAt: timeMatch ? new Date(`${timeMatch[1]}T09:00:00Z`).toISOString() : new Date().toISOString(),
          createdAt: new Date().toISOString(),
          matchScore: 80,
          appliedAt: null,
          appliedVia: null,
          outcomeReason: "",
        };
        jobs.unshift(entry);
        added.push(entry);
        existingKeys.add(key);
        existingUrls.add(urlKey);
      }
    } catch {}
  }

  saveTracker(jobs);
  return { ok: true, addedCount: added.length, totalTracked: jobs.length };
}

if (process.argv[1] === __filename) {
  discoverJobs().then((r) => console.log(JSON.stringify(r, null, 2))).catch((e) => { console.error(e.message); process.exit(1); });
}
