/**
 * Local JobAgent — https://github.com/sdhbyf2/local-jobagent
 * @author @sdhbyf2
 * @license MIT
 */
import fs from "node:fs";
import path from "node:path";
import {
  BROWSER_PROFILE_DIR,
  getPreferredCvPath,
  loadProfile,
  pickAnswerForQuestion,
} from "./copilot-helpers.mjs";

let activeCtx = null;

async function openContext(chromium) {
  if (activeCtx) {
    try { activeCtx.pages(); return activeCtx; } catch { activeCtx = null; }
  }
  if (!fs.existsSync(BROWSER_PROFILE_DIR)) fs.mkdirSync(BROWSER_PROFILE_DIR, { recursive: true });
  for (const channel of ["chrome", "msedge", undefined]) {
    try {
      const opts = { headless: false, slowMo: 40, viewport: { width: 1360, height: 900 } };
      if (channel) opts.channel = channel;
      const ctx = await chromium.launchPersistentContext(BROWSER_PROFILE_DIR, opts);
      activeCtx = ctx;
      ctx.on("close", () => { if (activeCtx === ctx) activeCtx = null; });
      return ctx;
    } catch {}
  }
  throw new Error("Could not launch Chrome/Chromium via Playwright. Run: npx playwright install chromium");
}

function buildUploadPayload(cvPath, profile) {
  const name = profile?.cv?.uploadFilename || path.basename(cvPath);
  const ext = path.extname(cvPath).toLowerCase();
  return {
    name,
    mimeType: ext === ".pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    buffer: fs.readFileSync(cvPath),
  };
}

export async function autofillJobInBrowser(job, { attemptSubmit = false } = {}) {
  if (!job?.applyUrl) return { ok: false, error: "Job has no apply URL." };
  const profile = loadProfile();
  const cvPath = getPreferredCvPath(job, profile);
  if (!cvPath) return { ok: false, error: "Master CV not found. Put your PDF in cv/ and set cv.masterFile in config/profile.json." };

  const { chromium } = await import("playwright");
  const ctx = await openContext(chromium);
  let page = await ctx.newPage();
  await page.goto(job.applyUrl, { waitUntil: "domcontentloaded", timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(2000);

  // Follow Apply / Easy Apply button if present
  const applyBtn = page.locator(
    'button[aria-label*="Easy Apply" i], a[aria-label*="Apply" i], button[aria-label*="Apply" i], button:has-text("Easy Apply"), button:has-text("Apply now"), a:has-text("Apply now"), a:has-text("Apply for this job")'
  ).first();
  if ((await applyBtn.count().catch(() => 0)) > 0 && (await applyBtn.isVisible().catch(() => false))) {
    const popupP = ctx.waitForEvent("page", { timeout: 4500 }).catch(() => null);
    await applyBtn.click({ timeout: 5000 }).catch(() => {});
    const popup = await popupP;
    if (popup) {
      page = popup;
      await page.waitForLoadState("domcontentloaded", { timeout: 15000 }).catch(() => {});
    }
    await page.waitForTimeout(2000);
  }

  // Never bypass CAPTCHAs or sign-in walls
  const gate = await page.evaluate(() => ({
    hasCaptcha: Boolean(document.querySelector('.g-recaptcha, .h-captcha, .cf-turnstile, iframe[src*="recaptcha" i], iframe[src*="hcaptcha" i], iframe[src*="turnstile" i]')),
    hasLogin: /\/login|\/checkpoint|\/signin/i.test(location.href),
  })).catch(() => ({ hasCaptcha: false, hasLogin: false }));

  const uploadPayload = buildUploadPayload(cvPath, profile);
  let uploaded = false;
  let filled = 0;

  // Upload CV
  const fileInputs = page.locator('input[type="file"]');
  const fCount = await fileInputs.count().catch(() => 0);
  for (let i = fCount - 1; i >= 0; i--) {
    await fileInputs.nth(i).setInputFiles(uploadPayload).catch(() => {});
    await page.waitForTimeout(1200);
    const has = await fileInputs.nth(i).evaluate((el) => (el.files?.length || 0) > 0).catch(() => false);
    if (has) { uploaded = true; break; }
  }

  const fieldMap = [
    ['input[name*="first" i], input[id*="first" i], input[autocomplete="given-name"]', profile.firstName],
    ['input[name*="last" i], input[id*="last" i], input[autocomplete="family-name"]', profile.lastName],
    ['input[name="name"], input[id*="systemfield_name" i], input[autocomplete="name"]', profile.fullName],
    ['input[type="email"], input[name*="email" i]', profile.email],
    ['input[type="tel"], input[name*="phone" i]', profile.phone],
    ['input[name*="linkedin" i], input[id*="linkedin" i]', profile.links?.linkedin],
    ['input[name*="github" i], input[id*="github" i]', profile.links?.github],
    ['input[name*="portfolio" i], input[name*="website" i]', profile.links?.portfolio],
    ['input[name*="postcode" i], input[id*="postcode" i], input[name*="zip" i]', profile.postcode],
    ['input[name*="city" i], input[id*="city" i], input[id*="town" i]', profile.city],
  ];
  for (const [sel, val] of fieldMap) {
    if (!val || /YOUR_|your-handle|example\.com/i.test(String(val))) continue;
    const loc = page.locator(sel).first();
    if ((await loc.count().catch(() => 0)) > 0 && (await loc.isVisible().catch(() => false))) {
      const cur = await loc.inputValue().catch(() => "");
      if (!cur.trim()) {
        await loc.fill(String(val)).catch(() => {});
        filled += 1;
      }
    }
  }

  // Fill open-ended textareas with user's own profile answers
  const textareas = page.locator("textarea");
  const tCount = await textareas.count().catch(() => 0);
  for (let i = 0; i < tCount; i++) {
    const ta = textareas.nth(i);
    if (!(await ta.isVisible().catch(() => false))) continue;
    const cur = await ta.inputValue().catch(() => "");
    if (cur.trim()) continue;
    const label = await ta.evaluate((el) => {
      const lbl = el.id ? document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.innerText : "";
      return (lbl || el.getAttribute("aria-label") || el.placeholder || el.name || "").trim();
    }).catch(() => "");
    const ans = pickAnswerForQuestion(label, job, profile);
    if (ans && !/^write a /i.test(ans)) {
      await ta.fill(ans).catch(() => {});
      filled += 1;
    }
  }

  let submitted = false;
  let blockedReason = gate.hasCaptcha
    ? "CAPTCHA present — please complete manually in Chrome"
    : gate.hasLogin
      ? "Sign-in required — please log in inside Chrome"
      : "Pre-filled in Chrome — review and submit";

  if (attemptSubmit && !gate.hasCaptcha && !gate.hasLogin && uploaded && filled >= 2) {
    const submitBtn = page.locator('button[type="submit"]:has-text("Submit"), button:has-text("Submit application"), button:has-text("Submit Application")').first();
    if ((await submitBtn.count().catch(() => 0)) > 0 && (await submitBtn.isVisible().catch(() => false))) {
      await submitBtn.click({ timeout: 5000 }).catch(() => {});
      await page.waitForTimeout(3500);
      const txt = await page.evaluate(() => document.body?.innerText || "").catch(() => "");
      if (/\/applications\/thanks\b|\/confirmation\b/i.test(page.url()) || /thank(?:s|\s+you)\b.*application|application\s+(?:has\s+been\s+|was\s+)?(?:submitted|received)/i.test(txt)) {
        submitted = true;
        blockedReason = null;
      } else {
        blockedReason = "Submit clicked — verify confirmation in Chrome tab";
      }
    }
  }

  await page.bringToFront().catch(() => {});
  return { ok: true, url: page.url(), uploaded, filled, submitted, blockedReason };
}
