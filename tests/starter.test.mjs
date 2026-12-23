/**
 * Local JobAgent — https://github.com/sdhbyf2/local-jobagent
 * @author @sdhbyf2
 * @license MIT
 */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { classifyEmailOutcome, detectActionNeeded } from "../scripts/gmail-sync.mjs";
import { buildMimeEmail } from "../scripts/email-apply.mjs";
import { daysSince, pickAnswerForQuestion, buildCalendarEventsIcs, classifyHiringSource } from "../scripts/copilot-helpers.mjs";
import { parseReedNextData, parseNhsJobsHtml, parseRssOrAtom, extractUkCity, isUkSearch } from "../scripts/discover.mjs";
import { runDoctor } from "../scripts/doctor.mjs";
import {
  buildCalendarEventModel,
  shouldSyncJobToCalendar,
  syncGoogleCalendar,
  syncCalDav,
  verifyCalendarFeedToken,
  buildGoogleAuthUrl,
} from "../scripts/calendar-sync.mjs";
import {
  scoreJobMatch,
  buildDeterministicDraft,
  buildFollowUpDraft,
  buildTailoredCvHtml,
  listConfiguredAiProviders,
  resolveProviderOrder,
  resolveModelForTask,
  callAiText,
  clearAiCooldowns,
  getModelDeprecationInfo,
  getConfiguredModelWarnings,
  fetchAvailableModels,
  PROVIDER_MODEL_CATALOG,
  extractJsonBlock,
  sanitizeTailoredJson,
  buildDeterministicPrep,
} from "../scripts/tailor.mjs";

test("detects LinkedIn rejection token in raw HTML payload", () => {
  const res = classifyEmailOutcome(
    "Your application to Operations Analyst at Example Corp",
    "Your update from Example Corp",
    "LinkedIn <jobs-noreply@linkedin.com>",
    '<a href="https://www.linkedin.com/jobs/?trk=email_jobs_application_rejected_01">View</a>',
  );
  assert.equal(res.kind, "Not Selected");
  assert.match(res.reason, /Operations Analyst/i);
});

test("detects LinkedIn viewed token as informational confirmation", () => {
  const res = classifyEmailOutcome(
    "Your application was viewed by Example Corp",
    "Your application was viewed",
    "LinkedIn <jobs-noreply@linkedin.com>",
    '<a href="https://www.linkedin.com/jobs/?trk=email_jobs_application_viewed_01">View</a>',
  );
  assert.equal(res.kind, "Confirmation");
});

test("classifies explicit rejections, bounces, and cognitive assessments", () => {
  assert.equal(
    classifyEmailOutcome(
      "Update on your application",
      "Unfortunately, we won't be proceeding with your application.",
      "talent@example.com",
    ).kind,
    "Not Selected",
  );
  assert.equal(
    classifyEmailOutcome(
      "Lead Designer - Example Co",
      "Thank you for applying. On this occasion, your resume was not selected for the next stage.",
      "jobs@workablemail.com",
    ).kind,
    "Not Selected",
  );
  assert.equal(
    classifyEmailOutcome(
      "Next step with Example Co",
      "Next is a short cognitive assessment measuring pattern recognition.",
      "hiring@example.com",
    ).kind,
    "Assessment",
  );
  assert.equal(
    classifyEmailOutcome(
      "Delivery Status Notification (Failure)",
      "Address not found",
      "MAILER-DAEMON@googlemail.com",
    ).kind,
    "Bounce",
  );
});

test("keeps generic application confirmations and high-volume notes as Confirmation", () => {
  assert.equal(
    classifyEmailOutcome(
      "Thank you for applying",
      "Thank you for applying to Example Co! We have received your application and will review it soon.",
      "noreply@example.com",
    ).kind,
    "Confirmation",
  );
  assert.equal(
    classifyEmailOutcome(
      "Application update",
      "We are unable to personally respond to every applicant due to high volume.",
      "careers@example.com",
    ).kind,
    "ignore",
  );
});

test("buildMimeEmail builds multipart MIME with PDF attachment", () => {
  const tmpFile = path.join(os.tmpdir(), `jc-test-${Date.now()}.pdf`);
  fs.writeFileSync(tmpFile, Buffer.from("%PDF-1.4 sample"));
  try {
    const mime = buildMimeEmail({
      from: "sender@example.com",
      to: "hiring@example.com",
      subject: "Application — Project Manager",
      body: "Hello hiring team,\nPlease find my CV attached.",
      attachmentPath: tmpFile,
      attachmentFilename: "Candidate_CV.pdf",
    });
    assert.match(mime, /Content-Type: multipart\/mixed;/);
    assert.match(mime, /filename="Candidate_CV\.pdf"/);
    assert.match(mime, /To: hiring@example\.com/);
    assert.doesNotMatch(mime, /undefined|null/);
  } finally {
    fs.unlinkSync(tmpFile);
  }
});

test("scoreJobMatch and buildDeterministicDraft work for any profession", () => {
  const profile = {
    fullName: "Jordan Lee",
    email: "jordan@example.org",
    phone: "+44 7123 456789",
    links: { linkedin: "https://linkedin.com/in/jordan-lee" },
    preferences: {
      targetRoles: ["Operations Manager"],
      searchKeywords: ["budgeting", "logistics", "stakeholders"],
      workAuthorizationNote: "Eligible to work full-time without sponsorship.",
    },
    answers: {
      summary: "Operations manager skilled in budgeting, logistics, and vendor coordination.",
      motivation: "Excited to contribute to {company} as {role}.",
      recentProjectOrAchievement: "Cut warehouse turnaround times by 18% through process mapping.",
    },
  };
  const job = {
    company: "Northstar Logistics",
    title: "Operations Manager",
    description: "Manage budgeting, logistics workflows, vendor relationships, and stakeholders.",
  };
  const match = scoreJobMatch(job, profile);
  assert.ok(match.score >= 60, `Expected match >= 60, got ${match.score}`);
  assert.ok(match.matched.includes("budgeting"));
  assert.ok(match.matched.includes("logistics"));

  const draft = buildDeterministicDraft(job, profile, match);
  assert.match(draft, /Northstar Logistics/);
  assert.match(draft, /Operations Manager/);
  assert.match(draft, /Cut warehouse turnaround times/);
  assert.doesNotMatch(draft, /\{company\}|\{role\}/);
});

test("classifies extra English and non-English rejection emails", () => {
  const cases = [
    ["Role update", "We are no longer considering your candidacy for this opening.", "hr@example.com"],
    ["Your application", "We feel you are not the right fit for this role right now.", "talent@example.com"],
    ["Bewerbung", "Leider können wir Ihnen aktuell keine Zusage geben.", "jobs@beispiel.de"],
    ["Candidature", "Malheureusement, nous ne pouvons pas donner suite à votre candidature.", "rh@exemple.fr"],
    ["Postulación", "Lamentablemente no continuaremos con tu proceso.", "rrhh@ejemplo.es"],
    ["Sollicitatie", "Helaas hebben wij besloten om met andere kandidaten verder te gaan.", "hr@voorbeeld.nl"],
    ["Candidatura", "Infelizmente decidimos seguir com outro candidato.", "rh@exemplo.pt"],
  ];
  for (const [subj, body, from] of cases) {
    assert.equal(classifyEmailOutcome(subj, body, from).kind, "Not Selected", `Failed for: ${subj}`);
  }
});

test("classifies closed and on-hold requisitions separately from personal rejections", () => {
  assert.equal(
    classifyEmailOutcome("Position update", "This requisition has been closed by the hiring team.", "jobs@example.com").kind,
    "Closed / On Hold",
  );
  assert.equal(
    classifyEmailOutcome("Role status", "The position is on hold until next quarter.", "hr@example.com").kind,
    "Closed / On Hold",
  );
  assert.equal(
    classifyEmailOutcome("Update", "The position has been filled internally.", "talent@example.com").kind,
    "Closed / On Hold",
  );
});

test("buildFollowUpDraft, daysSince, and buildTailoredCvHtml work safely", () => {
  const tenDaysAgo = new Date(Date.now() - 10 * 86400000).toISOString();
  assert.ok(daysSince(tenDaysAgo) >= 9 && daysSince(tenDaysAgo) <= 11);

  const profile = {
    fullName: "Sam <Taylor>",
    email: "sam@example.org",
    phone: "+44 7111 222333",
    location: "Leeds, UK",
    links: { linkedin: "https://linkedin.com/in/sam-taylor" },
    preferences: { targetRoles: ["Finance Analyst"], searchKeywords: ["forecasting", "excel"] },
    answers: {
      summary: "Finance analyst focused on forecasting and budgeting.",
      recentProjectOrAchievement: "Automated monthly variance reporting.",
    },
    experience: [{ role: "Analyst", company: "Oak Co", dates: "2023–2026", bullets: ["Built cash-flow dashboards"] }],
  };
  const job = {
    company: "Riverbank",
    title: "Senior Finance Analyst",
    appliedAt: tenDaysAgo,
    description: "Lead forecasting, excel modeling, and reporting.",
  };

  const fu = buildFollowUpDraft(job, profile);
  assert.match(fu, /Riverbank/);
  assert.match(fu, /Senior Finance Analyst/);

  const html = buildTailoredCvHtml(job, profile);
  assert.match(html, /Sam &lt;Taylor&gt;/);
  assert.doesNotMatch(html, /Sam <Taylor>/);
  assert.match(html, /forecasting/);
  assert.match(html, /Built cash-flow dashboards/);

  const overridden = buildTailoredCvHtml(job, profile, null, {
    summary: "Tailored finance summary focused on forecasting.",
    experienceBullets: [["Rebuilt quarterly forecasting models"]],
  });
  assert.match(overridden, /Tailored finance summary/);
  assert.match(overridden, /Rebuilt quarterly forecasting models/);
});

test("universal AI helpers, fallback order, and anti-hallucination guardrail work", () => {
  const list = listConfiguredAiProviders({
    OLLAMA_URL: "http://127.0.0.1:11434",
    OPENAI_API_KEY: "test",
    ANTHROPIC_API_KEY: "test",
    OPENROUTER_API_KEY: "test",
    GROQ_API_KEY: "test",
    GEMINI_API_KEY: "test",
  });
  assert.equal(list.length, 6);
  assert.match(list[0], /^ollama:/);
  assert.match(list[1], /^openai:/);
  assert.match(list[2], /^anthropic:/);

  const parsed = extractJsonBlock('```json\n{"summary":"Led team cutting time by 20%","experienceBullets":[["Saved 99% of cost","Improved reporting accuracy"]]}\n```');
  assert.ok(parsed);
  const safe = sanitizeTailoredJson(parsed, {
    answers: { summary: "Cut turnaround time by 20% in operations." },
    experience: [{ role: "Analyst", company: "Co", bullets: ["Original bullet"] }],
  });
  assert.match(safe.summary, /20%/);
  assert.deepEqual(safe.experienceBullets[0], ["Improved reporting accuracy"]);
  assert.equal(safe.rejectedCount, 1);

  const prep = buildDeterministicPrep(
    { company: "Acme", title: "Project Lead", description: "Manage budgeting and stakeholders." },
    { answers: { motivation: "Excited for {role} at {company}.", recentProjectOrAchievement: "Shipped rollout on schedule." }, preferences: { searchKeywords: ["budgeting"] } },
  );
  assert.equal(prep.provider, "local-deterministic");
  assert.equal(prep.screeningAnswers.length, 3);
  assert.match(prep.screeningAnswers[0].answer, /Project Lead at Acme/);
});

test("custom provider order, fast/strong model tiers, and HTTP 429 fallback work", async () => {
  const env = {
    AI_PROVIDER_ORDER: "groq,gemini,ollama",
    GROQ_API_KEY: "test-groq",
    GEMINI_API_KEY: "test-gem",
    OLLAMA_URL: "http://127.0.0.1:11434",
  };
  const order = resolveProviderOrder(env);
  assert.deepEqual(order.slice(0, 3), ["groq", "gemini", "ollama"]);
  assert.equal(resolveModelForTask("groq", "coverLetter", env), "openai/gpt-oss-20b");
  assert.equal(resolveModelForTask("groq", "cv", env), "openai/gpt-oss-120b");
  assert.equal(
    resolveModelForTask("gemini", "coverLetter", env, { taskTiers: { coverLetter: "strong" }, models: { gemini: { strong: "custom-flash" } } }),
    "custom-flash",
  );

  const called = [];
  const fakeFetch = async (url) => {
    called.push(String(url));
    if (String(url).includes("groq.com")) return { ok: false, status: 429, json: async () => ({}) };
    return {
      ok: true,
      status: 200,
      json: async () => ({ candidates: [{ content: { parts: [{ text: "Fallback succeeded" }] } }] }),
    };
  };
  const res = await callAiText("Hello", { task: "coverLetter", env, prefs: {}, fetchImpl: fakeFetch });
  assert.equal(res.text, "Fallback succeeded");
  assert.match(res.provider, /^gemini:/);
  assert.equal(called.length, 2);
  assert.match(res.attempts[0].status, /429/);
  assert.equal(res.attempts[1].status, "ok");
});

test("defaults avoid retired models, deprecation warnings fire, cooldown skips 404, and live model discovery parses all providers", async () => {
  // Active defaults must not use retired / soon-to-shutdown IDs
  assert.equal(PROVIDER_MODEL_CATALOG.openai.fast, "gpt-6-luna");
  assert.equal(PROVIDER_MODEL_CATALOG.openai.strong, "gpt-6.2-sol");
  assert.equal(PROVIDER_MODEL_CATALOG.anthropic.fast, "claude-haiku-5-5");
  assert.equal(PROVIDER_MODEL_CATALOG.anthropic.strong, "claude-sonnet-5-5");
  assert.equal(getModelDeprecationInfo("openai", "gpt-4o-mini").replacement, "gpt-6-luna");
  assert.equal(getModelDeprecationInfo("anthropic", "claude-3-5-haiku-latest").replacement, "claude-haiku-5-5");
  assert.equal(getModelDeprecationInfo("openai", "gpt-6-luna"), null);

  const warns = getConfiguredModelWarnings(
    { OPENAI_API_KEY: "test", OPENAI_MODEL_FAST: "gpt-4o-mini", ANTHROPIC_API_KEY: "test" },
    { order: ["openai", "anthropic"], models: { anthropic: { strong: "claude-sonnet-4-20250514" } } },
  );
  assert.ok(warns.some((w) => w.provider === "openai" && w.model === "gpt-4o-mini" && w.replacement === "gpt-6-luna"));
  assert.ok(warns.some((w) => w.provider === "anthropic" && w.model === "claude-sonnet-4-20250514" && w.replacement === "claude-sonnet-5-5"));

  // 404 cooldown prevents hammering a dead model on the next call
  clearAiCooldowns();
  let openaiCalls = 0;
  const env = { AI_PROVIDER_ORDER: "openai,gemini", OPENAI_API_KEY: "k", GEMINI_API_KEY: "g", OPENAI_MODEL_FAST: "gpt-4o-mini" };
  const fakeFetch = async (url) => {
    if (String(url).includes("openai.com")) { openaiCalls += 1; return { ok: false, status: 404, headers: new Headers(), json: async () => ({}) }; }
    return { ok: true, status: 200, headers: new Headers(), json: async () => ({ candidates: [{ content: { parts: [{ text: "ok-from-gemini" }] } }] }) };
  };
  const a1 = [];
  const r1 = await callAiText("hi", { task: "coverLetter", env, prefs: {}, fetchImpl: fakeFetch, attemptsOut: a1 });
  assert.equal(r1.text, "ok-from-gemini");
  assert.match(a1[0].status, /404.*gpt-6-luna/i);
  assert.equal(openaiCalls, 1);

  const a2 = [];
  const r2 = await callAiText("hi", { task: "coverLetter", env, prefs: {}, fetchImpl: fakeFetch, attemptsOut: a2 });
  assert.equal(r2.text, "ok-from-gemini");
  assert.equal(openaiCalls, 1);
  assert.match(a2[0].status, /cooldown/i);
  clearAiCooldowns();

  // Live model discovery across all 6 provider response shapes
  const liveFetch = async (url) => {
    const u = String(url);
    if (u.includes("/api/tags")) return { ok: true, status: 200, json: async () => ({ models: [{ name: "llama3.2" }, { name: "qwen2.5-coder:7b" }] }) };
    if (u.includes("openai.com/v1/models")) return { ok: true, status: 200, json: async () => ({ data: [{ id: "gpt-6-luna" }, { id: "whisper-1" }, { id: "gpt-6.2-sol" }] }) };
    if (u.includes("anthropic.com/v1/models")) return { ok: true, status: 200, json: async () => ({ data: [{ id: "claude-haiku-5-5" }, { id: "claude-sonnet-5-5" }] }) };
    if (u.includes("openrouter.ai/api/v1/models")) return { ok: true, status: 200, json: async () => ({ data: [{ id: "openai/gpt-6-luna" }, { id: "meta-llama/llama-3.3-70b-instruct:free" }] }) };
    if (u.includes("groq.com/openai/v1/models")) return { ok: true, status: 200, json: async () => ({ data: [{ id: "openai/gpt-oss-20b" }, { id: "whisper-large-v3" }] }) };
    if (u.includes("generativelanguage.googleapis.com")) return { ok: true, status: 200, json: async () => ({ models: [{ name: "models/gemini-3.5-flash-lite", supportedGenerationMethods: ["generateContent"] }, { name: "models/embedding-001", supportedGenerationMethods: ["embedContent"] }] }) };
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const live = await fetchAvailableModels({
    OLLAMA_URL: "http://127.0.0.1:11434",
    OPENAI_API_KEY: "k",
    ANTHROPIC_API_KEY: "k",
    OPENROUTER_API_KEY: "k",
    GROQ_API_KEY: "k",
    GEMINI_API_KEY: "k",
  }, { fetchImpl: liveFetch });
  assert.equal(live.providers.ollama.count, 2);
  assert.deepEqual(live.providers.openai.models, ["gpt-6-luna", "gpt-6.2-sol"]);
  assert.deepEqual(live.providers.anthropic.models, ["claude-haiku-5-5", "claude-sonnet-5-5"]);
  assert.equal(live.providers.openrouter.models[0], "meta-llama/llama-3.3-70b-instruct:free");
  assert.deepEqual(live.providers.groq.models, ["openai/gpt-oss-20b"]);
  assert.deepEqual(live.providers.gemini.models, ["gemini-3.5-flash-lite"]);
});

test("supports blue-collar, entry-level service, and white-collar roles without placeholder leaks", () => {
  const blueCollar = {
    fullName: "Sam Carter",
    email: "sam.carter@example.org",
    phone: "+44 7700 900201",
    city: "Birmingham",
    links: { linkedin: "https://www.linkedin.com/in/your-handle/" },
    preferences: {
      targetRoles: ["Forklift Driver"],
      searchKeywords: ["forklift", "counterbalance", "warehouse", "picking", "packing", "shifts"],
      certifications: "Counterbalance Forklift Licence, CSCS Green Card, Full UK Driving Licence",
      availability: "Flexible across day, night, and weekend shifts",
      noticePeriod: "Immediate start",
      salaryExpectation: "£14.50/hr",
      workAuthorizationNote: "Full right to work in the UK.",
    },
    answers: {
      summary: "Reliable warehouse operative with 4 years experience.",
      motivation: "Write a short, natural template explaining why you are excited to apply for roles in your field.",
      recentProjectOrAchievement: "Describe one concrete project, result, or problem you solved in your own words.",
      stakeholderExample: "Trained 3 new starters on loading bay safety.",
    },
  };
  const job = {
    company: "Midlands Depot",
    title: "Counterbalance Forklift Driver",
    description: "Busy warehouse seeking forklift operative for picking, packing, night shifts. CSCS card preferred.",
  };
  const m = scoreJobMatch(job, blueCollar);
  assert.ok(m.matched.includes("forklift"));
  assert.ok(m.matched.includes("cscs"));
  assert.ok(!m.missing.includes("busy") && !m.missing.includes("seeking"));

  const draft = buildDeterministicDraft(job, blueCollar, m);
  assert.doesNotMatch(draft, /your-handle|Write a short|Describe one concrete/i);
  assert.match(draft, /Counterbalance Forklift Licence/);
  assert.match(draft, /night, and weekend shifts/);

  const cvHtml = buildTailoredCvHtml(job, blueCollar, m);
  assert.match(cvHtml, /Licences &amp; Certifications/);
  assert.match(cvHtml, /Availability &amp; Shifts/);

  assert.match(pickAnswerForQuestion("Do you hold a valid forklift licence or CSCS card?", job, blueCollar), /CSCS Green Card/);
  assert.match(pickAnswerForQuestion("What shifts are you available to work?", job, blueCollar), /weekend shifts/);
  assert.match(pickAnswerForQuestion("Expected hourly pay rate?", job, blueCollar), /14\.50\/hr/);
  assert.match(pickAnswerForQuestion("Do you have the right to work?", job, blueCollar), /Full right to work/);
});

test("discovers local blue-collar, trades, hospitality, retail, and care jobs via Reed, NHS Jobs, and RSS parsers", () => {
  assert.equal(extractUkCity("Birmingham, UK"), "Birmingham");
  assert.equal(extractUkCity("Remote United Kingdom"), "");
  assert.equal(isUkSearch("London, UK", {}), true);
  assert.equal(isUkSearch("Austin, TX, USA", {}), false);

  const reedHtml = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
    props: {
      pageProps: {
        searchResults: {
          jobs: [{
            profileName: "Midlands Depot Ltd",
            url: "/jobs/warehouse-operative/57640961",
            jobDetail: {
              jobId: 57640961,
              jobTitle: "Warehouse Operative",
              displayLocationName: "Birmingham",
              salaryFrom: 28500,
              salaryTo: 30000,
              dateCreated: "2026-12-20T09:00:00Z",
              jobDescriptionSnippet: "Picking, packing, forklift licence preferred.",
            },
          }],
        },
      },
    },
  })}</script>`;
  const reed = parseReedNextData(reedHtml, "Birmingham");
  assert.equal(reed.length, 1);
  assert.equal(reed[0].portal, "Reed");
  assert.equal(reed[0].company, "Midlands Depot Ltd");
  assert.equal(reed[0].applyUrl, "https://www.reed.co.uk/jobs/warehouse-operative/57640961");
  assert.equal(reed[0].salary, "28500 - 30000");

  const nhsHtml = `<li data-test="search-result">
    <a href="/candidate/jobadvert/L0121-26-1053?keyword=care" data-test="search-result-job-title">Care Assistant</a>
    <div data-test="search-result-location"><h3>University Hospitals Trust</h3>Birmingham B9 5SS</div>
    <li data-test="search-result-salary">Salary: £25,000 a year</li>
  </li>`;
  const nhs = parseNhsJobsHtml(nhsHtml, "Birmingham");
  assert.equal(nhs.length, 1);
  assert.equal(nhs[0].portal, "NHS Jobs");
  assert.equal(nhs[0].title, "Care Assistant");
  assert.equal(nhs[0].company, "University Hospitals Trust");
  assert.equal(nhs[0].applyUrl, "https://www.jobs.nhs.uk/candidate/jobadvert/L0121-26-1053");

  const rssXml = `<rss><channel><item><title>Electrician - Sparky Trades Ltd</title><link>https://example.org/jobs/elec-1</link><description>CSCS required, van provided.</description><pubDate>Tue, 22 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>`;
  const rss = parseRssOrAtom(rssXml, "alerts.example", "Manchester");
  assert.equal(rss.length, 1);
  assert.equal(rss[0].company, "Sparky Trades Ltd");
  assert.equal(rss[0].applyUrl, "https://example.org/jobs/elec-1");
});

test("runDoctor checks readiness and deprecated models without ever leaking secrets", () => {
  const secretKey = "FAKE_TEST_API_KEY_NEVER_PRINT_123456";
  const secretPass = "my-secret-app-password-xyz";
  const report = runDoctor({
    env: {
      HOST: "127.0.0.1",
      GMAIL_USER: "private@example.org",
      GMAIL_APP_PASSWORD: secretPass,
      OPENAI_API_KEY: secretKey,
      OPENAI_MODEL_FAST: "gpt-4o-mini",
      AI_PROVIDER_ORDER: "openai",
    },
    profile: {
      fullName: "Alex Example",
      email: "alex@example.org",
      links: { linkedin: "https://linkedin.com/in/alex-example" },
      preferences: { searchKeywords: ["warehouse"] },
      answers: { summary: "Experienced warehouse operative." },
    },
    aiPrefs: {},
  });
  const blob = JSON.stringify(report);
  assert.equal(report.ok, true);
  assert.ok(!blob.includes(secretKey), "Secret API key leaked in doctor output");
  assert.ok(!blob.includes(secretPass), "Secret App Password leaked in doctor output");
  assert.ok(!blob.includes("private@example.org"), "Private email leaked in doctor output");
  const aiCheck = report.checks.find((c) => c.name === "AI routing");
  assert.equal(aiCheck.status, "warn");
  assert.match(aiCheck.detail, /gpt-4o-mini.*gpt-6-luna/i);
});

test("buildCalendarEventsIcs outputs valid RFC 5545 reminders with proper escaping", () => {
  const ics = buildCalendarEventsIcs([
    {
      id: "cal-1",
      company: "Northwind, Ltd; UK",
      title: "Warehouse Lead",
      status: "Interview",
      location: "Birmingham, UK",
      portal: "Reed",
      applyUrl: "https://example.org/jobs/1",
      outcomeReason: "Bring CSCS card\nAsk for Jane",
    },
    {
      id: "cal-2",
      company: "Riverbank",
      title: "Finance Analyst",
      status: "Awaiting Response",
      appliedAt: "2026-12-10T10:00:00.000Z",
    },
  ]);
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /END:VCALENDAR\r\n$/);
  assert.match(ics, /SUMMARY:Interview: Northwind\\, Ltd\\; UK — Warehouse Lead/);
  assert.match(ics, /DESCRIPTION:.*Bring CSCS card\\nAsk for Jane/);
  assert.match(ics, /SUMMARY:Follow up: Riverbank — Finance Analyst/);
  assert.doesNotMatch(ics, /undefined|null/);
});

test("calendar sync supports Google Calendar REST, CalDAV, exact interviewAt, and timing-safe feed tokens", async () => {
  const interviewJob = {
    id: "j-int",
    company: "Northstar Logistics",
    title: "Operations Lead",
    status: "Interview",
    interviewAt: "2027-01-05T14:30",
    location: "Birmingham",
    portal: "Reed",
  };
  const rejectedJob = {
    id: "j-rej",
    company: "Old Co",
    title: "Clerk",
    status: "Not Selected",
    googleEventId: "g-old-1",
    caldavSynced: true,
  };
  assert.equal(shouldSyncJobToCalendar(interviewJob), "upsert");
  assert.equal(shouldSyncJobToCalendar(rejectedJob), "delete");

  const ev = buildCalendarEventModel(interviewJob);
  assert.equal(ev.summary, "Interview: Northstar Logistics — Operations Lead");
  assert.equal(ev.end.getTime() - ev.start.getTime(), 60 * 60 * 1000);

  // Google Auth URL includes offline + consent for refresh token
  const authUrl = buildGoogleAuthUrl({ GOOGLE_CLIENT_ID: "cid-123" });
  assert.match(authUrl, /access_type=offline/);
  assert.match(authUrl, /prompt=consent/);
  assert.match(authUrl, /calendar\.events/);

  // Google Calendar create + delete mock
  const gCalls = [];
  const fakeGFetch = async (url, opts = {}) => {
    gCalls.push({ url: String(url), method: opts.method || "GET" });
    if (String(url).includes("oauth2.googleapis.com/token")) {
      return { ok: true, status: 200, json: async () => ({ access_token: "fake-tok" }) };
    }
    if (opts.method === "POST") return { ok: true, status: 200, json: async () => ({ id: "g-new-1" }) };
    if (opts.method === "DELETE") return { ok: true, status: 204, json: async () => ({}) };
    return { ok: false, status: 500, json: async () => ({}) };
  };
  const gRes = await syncGoogleCalendar([interviewJob, rejectedJob], {
    env: { GOOGLE_CLIENT_ID: "c", GOOGLE_CLIENT_SECRET: "s", GOOGLE_REFRESH_TOKEN: "r", GOOGLE_CALENDAR_ID: "primary" },
    fetchImpl: fakeGFetch,
  });
  assert.equal(gRes.created, 1);
  assert.equal(gRes.deleted, 1);
  assert.equal(interviewJob.googleEventId, "g-new-1");
  assert.equal(rejectedJob.googleEventId, undefined);

  // CalDAV PUT + DELETE mock
  const cdCalls = [];
  const jobCd = { id: "j-cd", company: "Harbor Health", title: "Care Assistant", status: "Assessment" };
  const rejCd = { id: "j-cd-del", company: "Old Co", title: "Driver", status: "Closed / On Hold", caldavSynced: true };
  const fakeCdFetch = async (url, opts = {}) => {
    cdCalls.push({ url: String(url), method: opts.method || "GET", ct: opts.headers?.["Content-Type"] });
    return { ok: true, status: opts.method === "PUT" ? 201 : 204 };
  };
  const cdRes = await syncCalDav([jobCd, rejCd], {
    env: { CALDAV_URL: "https://caldav.example.com/dav/user/Default/", CALDAV_USER: "u", CALDAV_PASS: "p" },
    fetchImpl: fakeCdFetch,
  });
  assert.equal(cdRes.upserted, 1);
  assert.equal(cdRes.deleted, 1);
  assert.equal(cdCalls[0].method, "PUT");
  assert.match(cdCalls[0].ct, /text\/calendar/);
  assert.equal(cdCalls[1].method, "DELETE");

  // Feed token verification (timing-safe)
  const envTok = { CALENDAR_FEED_TOKEN: "0123456789abcdef0123456789abcdef" };
  assert.equal(verifyCalendarFeedToken("0123456789abcdef0123456789abcdef", envTok), true);
  assert.equal(verifyCalendarFeedToken("wrong-token", envTok), false);
});

test("classifyHiringSource distinguishes agencies from direct employers and adjusts cover letter wording", () => {
  const agencyJob = {
    company: "Oho Group",
    title: "Senior Backend Engineer",
    applyUrl: "https://www.oho.co.uk/jobs/JL14-senior-backend-engineer/",
    description: "Our client is a fast-growing business looking for a backend engineer.",
  };
  const directJob = {
    company: "Monzo",
    title: "Backend Engineer",
    applyUrl: "https://boards.greenhouse.io/monzo/jobs/12345",
    description: "Join our team at Monzo building banking infrastructure.",
  };
  assert.equal(classifyHiringSource(agencyJob).type, "agency");
  assert.equal(classifyHiringSource(directJob).type, "direct");

  const prof = {
    fullName: "Alex Example",
    answers: { motivation: "Excited to join {company} as {role}." },
    preferences: { searchKeywords: ["backend"] },
  };
  const agencyDraft = buildDeterministicDraft(agencyJob, prof);
  assert.match(agencyDraft, /Hi Oho Group Team,/);
  assert.match(agencyDraft, /your client/);
  assert.doesNotMatch(agencyDraft, /position at Oho Group|join Oho Group/i);

  const directDraft = buildDeterministicDraft(directJob, prof);
  assert.match(directDraft, /Hi Monzo Hiring Team,/);
  assert.match(directDraft, /Monzo/);
});

test("detectActionNeeded flags assessments, scheduling, and reply requests while ignoring boilerplate and rejections", () => {
  const assess = detectActionNeeded(
    "Next step with PE Insights",
    "Thank you for completing FirstMind! Please complete your step 2 cognitive assessment by Friday.",
    "talent@example.org",
  );
  assert.ok(assess);
  assert.equal(assess.actionType, "assessment");
  assert.match(assess.deadline, /Friday/i);

  const sched = detectActionNeeded(
    "Quick intro call",
    "Great speaking — please share your availability or book a slot via https://calendly.com/demo/intro.",
    "recruiter@example.org",
  );
  assert.equal(sched.actionType, "schedule");

  const reply = detectActionNeeded(
    "Quick question on your application",
    "Before we can proceed, could you please confirm your right to work and notice period?",
    "hiring@example.org",
  );
  assert.equal(reply.actionType, "reply");

  assert.equal(detectActionNeeded("Thank you for applying", "No action required — we will be in touch if shortlisted.", "noreply@example.org"), null);
  assert.equal(detectActionNeeded("Application update", "Unfortunately we won't be proceeding with your application.", "talent@example.org"), null);
  assert.equal(detectActionNeeded("Your application was viewed", "Please view your update.", "jobs-noreply@linkedin.com"), null);
  assert.equal(detectActionNeeded("Well done, you have completed FirstMind", "Thanks for completing the FirstMind assessment.", "insights@firstmind.com"), null);
  assert.equal(detectActionNeeded("Thank you for applying", "Please let us know if you require any reasonable adjustments during the process.", "hr@example.org"), null);
  assert.equal(classifyEmailOutcome("Don't miss AI conversations", "Join the group discussion", "LinkedIn <groups-noreply@linkedin.com>").kind, "ignore");
});
