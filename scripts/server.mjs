/**
 * Local JobAgent — https://github.com/sdhbyf2/local-jobagent
 * @author @sdhbyf2
 * @license MIT
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import {
  APPLIED_STATUSES,
  TAILORED_DIR,
  loadEnvLocal,
  loadProfile,
  saveProfile,
  loadAiPreferences,
  saveAiPreferences,
  loadTracker,
  saveTracker,
  loadSentLog,
  appendSentLog,
  getMasterCvPath,
  buildCalendarEventsIcs,
  classifyHiringSource,
} from "./copilot-helpers.mjs";
import { syncEmailOutcomes } from "./gmail-sync.mjs";
import { discoverJobs } from "./discover.mjs";
import { autofillJobInBrowser } from "./playwright-apply.mjs";
import {
  tailorForJob,
  scoreJobMatch,
  buildFollowUpDraft,
  generateTailoredCvPdf,
  generateInterviewPrep,
  listConfiguredAiProviders,
  resolveProviderOrder,
  fetchAvailableModels,
  testAiRouting,
  clearAiCooldowns,
  getConfiguredModelWarnings,
  DEFAULT_PROVIDER_ORDER,
  DEFAULT_TASK_TIERS,
  PROVIDER_MODEL_CATALOG,
  DEPRECATED_MODELS,
  CATALOG_VERIFIED_DATE,
} from "./tailor.mjs";
import { sendEmailApplication } from "./email-apply.mjs";
import {
  syncCalendar,
  getCalendarConfigStatus,
  getOrCreateCalendarFeedToken,
  verifyCalendarFeedToken,
  getCalendarFeedJobs,
} from "./calendar-sync.mjs";

loadEnvLocal();
const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.JOB_COPILOT_PORT || 4456);
let liveModelsCache = null;

function renderAppHtml() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Local JobAgent — Free Local-First Job Tracker</title>
<style>
  :root { --bg:#0c100f; --card:#131917; --panel:#0f1513; --border:#24302c; --text:#edf2ef; --muted:#98a89e; --accent:#c9b58d; --green:#22c55e; }
  * { box-sizing:border-box; }
  body { margin:0; font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif; background:var(--bg); color:var(--text); line-height:1.45; }
  .nav { position:sticky; top:0; z-index:40; background:#0f1513; border-bottom:1px solid var(--border); padding:0 16px; min-height:48px; display:flex; align-items:center; gap:8px; overflow-x:auto; scrollbar-width:none; }
  .nav::-webkit-scrollbar { display:none; }
  .brand { font-weight:800; font-size:13px; letter-spacing:.05em; color:var(--accent); white-space:nowrap; margin-right:6px; flex-shrink:0; }
  .nav-btn { background:transparent; color:var(--muted); border:1px solid transparent; border-radius:6px; padding:6px 10px; font-size:12px; font-weight:600; cursor:pointer; white-space:nowrap; flex-shrink:0; }
  .nav-btn:hover { color:var(--text); background:#17211e; }
  .nav-btn.active { background:var(--accent); color:#0b0f0e; }
  .container { max-width:100%; width:100%; margin:0 auto; padding:16px 20px 36px; }
  .panel { background:var(--card); border:1px solid var(--border); border-radius:12px; padding:18px; }
  .title { margin:0 0 4px; font-size:17px; color:var(--accent); }
  .sub { margin:0 0 14px; font-size:12.5px; color:var(--muted); }
  .row-between { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; flex-wrap:wrap; margin-bottom:14px; }
  .btn { display:inline-flex; align-items:center; gap:5px; padding:7px 11px; border-radius:7px; font-size:12px; font-weight:600; border:1px solid var(--border); background:#17211e; color:var(--text); cursor:pointer; text-decoration:none; white-space:nowrap; }
  .btn:hover { border-color:var(--accent); color:var(--accent); }
  .btn.primary { background:rgba(201,181,141,.14); border-color:rgba(201,181,141,.5); color:var(--accent); }
  .btn.solid { background:var(--accent); border-color:var(--accent); color:#0b0f0e; }
  .kpis { display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); gap:10px; margin-bottom:14px; }
  .kpi { background:var(--panel); border:1px solid var(--border); border-radius:10px; padding:12px; text-align:left; color:var(--text); cursor:pointer; font-family:inherit; }
  .kpi:hover { border-color:#3d524b; }
  .kpi.active { border-color:var(--accent); background:rgba(201,181,141,.08); }
  .kpi-l { font-size:11px; color:var(--muted); font-weight:600; }
  .kpi-v { font-size:22px; font-weight:800; margin-top:4px; font-variant-numeric:tabular-nums; }
  .kpi-s { font-size:10.5px; color:var(--muted); margin-top:3px; line-height:1.3; }
  .toolbar { display:flex; flex-wrap:nowrap; align-items:center; gap:8px; padding:10px 12px; background:var(--panel); border:1px solid var(--border); border-radius:10px; margin-bottom:12px; }
  .toolbar select { flex:0 0 auto; width:auto; max-width:200px; }
  .toolbar-meta { flex:0 0 auto; font-size:11.5px; color:var(--muted); white-space:nowrap; }
  input, select, textarea { background:#0b0f0e; color:var(--text); border:1px solid var(--border); border-radius:7px; padding:8px 10px; font-size:12.5px; font-family:inherit; }
  input:focus, select:focus, textarea:focus { outline:none; border-color:var(--accent); }
  .search { flex:1 1 240px; min-width:160px; width:auto; }
  .pills { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:12px; }
  .pill { background:var(--panel); color:var(--muted); border:1px solid var(--border); border-radius:999px; padding:5px 11px; font-size:11.5px; font-weight:600; cursor:pointer; }
  .pill.active { background:var(--accent); color:#0b0f0e; border-color:var(--accent); }
  .table-wrap { border:1px solid var(--border); border-radius:10px; overflow:hidden; background:#0e1412; }
  table { width:100%; border-collapse:collapse; table-layout:fixed; font-size:12.5px; }
  th { background:#121a17; color:var(--muted); font-size:10.5px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; padding:11px 14px; text-align:left; border-bottom:1px solid var(--border); }
  tr.ar-row { border-bottom:1px solid rgba(36,48,44,.75); }
  tr.ar-row:hover { background:rgba(201,181,141,.03); }
  td { padding:12px 14px; vertical-align:top; overflow-wrap:anywhere; }
  .sep { color:#4f635c; font-weight:700; margin:0 5px; }
  .meta { font-size:11px; color:var(--muted); margin-top:4px; }
  .link { color:var(--accent); font-weight:600; text-decoration:none; }
  .link:hover { text-decoration:underline; }
  .badge { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:700; border:1px solid var(--border); }
  .st-select { width:100%; max-width:190px; padding:5px 8px; font-size:11.5px; font-weight:700; }
  .drawer td { background:#111815; padding:14px 16px; border-bottom:1px solid var(--border); }
  .drawer-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px; }
  .box { background:#0c1210; border:1px solid var(--border); border-radius:8px; padding:10px 12px; font-size:12px; min-width:0; }
  .box-t { font-size:10.5px; font-weight:700; text-transform:uppercase; color:var(--accent); margin-bottom:5px; }
  .form-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; }
  .kv-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:10px; margin-bottom:14px; }
  .kv { background:var(--panel); border:1px solid var(--border); border-radius:8px; padding:10px 12px; min-width:0; }
  .kv.full { grid-column:1 / -1; }
  .kv-k { font-size:10.5px; font-weight:700; text-transform:uppercase; letter-spacing:.05em; color:var(--muted); }
  .kv-v { font-size:12.5px; font-weight:600; color:var(--text); margin-top:3px; overflow-wrap:anywhere; }
  .field { display:flex; flex-direction:column; gap:5px; font-size:12px; }
  .field label { color:var(--muted); font-weight:600; }
  .hide { display:none; }
  .modal-bg { position:fixed; inset:0; background:rgba(0,0,0,.72); z-index:90; display:none; align-items:center; justify-content:center; padding:14px; }
  .modal-bg.open { display:flex; }
  .modal-card { background:var(--card); border:1px solid var(--border); border-radius:12px; width:min(760px,96vw); max-height:90vh; overflow:auto; padding:18px; }
  .chip { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; border:1px solid var(--border); background:var(--panel); margin:2px 4px 2px 0; }
  .chip.ok { color:#4ade80; border-color:rgba(34,197,94,.4); }
  .chip.miss { color:#fbbf24; border-color:rgba(245,158,11,.4); }
  .chip.due { color:#fbbf24; border-color:rgba(245,158,11,.45); background:rgba(245,158,11,.08); }
  .chip.overdue { color:#f87171; border-color:rgba(239,68,68,.45); background:rgba(239,68,68,.08); }
  .bar-row { display:grid; grid-template-columns:170px 1fr 120px; gap:10px; align-items:center; padding:8px 0; border-bottom:1px solid rgba(36,48,44,.65); font-size:12.5px; }
  .bar-track { height:10px; background:#0b0f0e; border:1px solid var(--border); border-radius:999px; overflow:hidden; }
  .bar-fill { height:100%; background:var(--accent); border-radius:999px; }
  .bar-fill.ok { background:#22c55e; }
  .ins-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:14px; margin-top:14px; }
  .code-pre { background:#0b0f0e; border:1px solid var(--border); border-radius:8px; padding:10px 12px; font-size:11.5px; overflow-x:auto; white-space:pre-wrap; word-break:break-word; max-width:100%; margin:8px 0; color:#d7e2dc; }
  @media (max-width:860px) { .ins-grid { grid-template-columns:1fr; } .bar-row { grid-template-columns:110px 1fr 90px; font-size:11.5px; } }
  @media (max-width:1100px) { .kpis { grid-template-columns:repeat(3,minmax(0,1fr)); } }
  @media (max-width:860px) {
    .container { padding:12px; }
    .panel { padding:14px; }
    .nav { padding:8px 10px; gap:4px; }
    .nav-btn { padding:5px 8px; font-size:11.5px; }
    .brand { font-size:12px; margin-right:2px; }
    .kpis { grid-template-columns:repeat(2,minmax(0,1fr)); }
    .drawer-grid, .form-grid, .kv-grid { grid-template-columns:1fr; }
    .toolbar { flex-wrap:wrap; }
    .toolbar select { flex:1 1 140px; max-width:none; }
    .toolbar-meta { flex-basis:100%; }
    .table-wrap { border:none; background:transparent; }
    table, thead, tbody, tr, td { display:block; width:100% !important; }
    thead { display:none; }
    tr.ar-row { background:var(--panel); border:1px solid var(--border); border-radius:10px; margin-bottom:10px; padding:12px; }
    td { padding:6px 0; border:none; }
    td::before { content:attr(data-label); display:block; font-size:10px; font-weight:700; text-transform:uppercase; color:var(--muted); margin-bottom:2px; }
    td.lead::before { display:none; }
    .st-select { max-width:100%; }
  }
</style>
</head>
<body>
<nav class="nav">
  <span class="brand">LOCAL JOBAGENT</span>
  <button class="nav-btn active" data-tab="applied">Applied Roles</button>
  <button class="nav-btn" data-tab="queue">Ready Queue</button>
  <button class="nav-btn" data-tab="insights">Insights</button>
  <button class="nav-btn" data-tab="add">Add Job</button>
  <button class="nav-btn" data-tab="profile">My Profile</button>
  <button class="nav-btn" data-tab="settings">Settings</button>
</nav>
<div class="container">
  <section id="tab-applied" class="panel"></section>
  <section id="tab-queue" class="panel hide"></section>
  <section id="tab-insights" class="panel hide"></section>
  <section id="tab-add" class="panel hide"></section>
  <section id="tab-profile" class="panel hide"></section>
  <section id="tab-settings" class="panel hide"></section>
</div>
<div id="modal-bg" class="modal-bg" role="dialog" aria-modal="true"><div id="modal-card" class="modal-card"></div></div>
<footer style="text-align:center;font-size:11.5px;color:var(--muted);padding:0 16px 24px;">
  Local JobAgent &middot; Built by <a class="link" href="https://github.com/sdhbyf2/local-jobagent" target="_blank" rel="noopener noreferrer">@sdhbyf2</a> &middot; MIT License &middot; Provided &ldquo;as is&rdquo; — verify all drafts &amp; recipients before sending &middot;
  <a class="link" href="https://github.com/sdhbyf2/local-jobagent/blob/main/TERMS_AND_DISCLAIMER.md" target="_blank" rel="noopener noreferrer">Terms</a> &middot;
  <a class="link" href="https://github.com/sdhbyf2/local-jobagent/blob/main/PRIVACY.md" target="_blank" rel="noopener noreferrer">Privacy</a> &middot;
  <a class="link" href="https://github.com/sdhbyf2/local-jobagent/blob/main/SECURITY.md" target="_blank" rel="noopener noreferrer">Security</a>
</footer>
<script>
const APPLIED = ['Awaiting Response','Interview','Assessment','Offer','Interview Lost','Not Selected','Closed / On Hold','Email Bounced'];
const IMAP_PRESETS = {
  gmail: { label:'Gmail (Google)', host:'imap.gmail.com', port:993, smtpHost:'smtp.gmail.com', smtpPort:465, note:'Enable 2-Step Verification and create a 16-char Google App Password.' },
  outlook: { label:'Outlook / Hotmail', host:'outlook.office365.com', port:993, smtpHost:'smtp-mail.outlook.com', smtpPort:587, note:'Use an App Password if 2FA is enabled. OAuth2 may be required on work accounts.' },
  yahoo: { label:'Yahoo Mail', host:'imap.mail.yahoo.com', port:993, smtpHost:'smtp.mail.yahoo.com', smtpPort:465, note:'Generate an App Password under Yahoo Account Security.' },
  icloud: { label:'iCloud Mail', host:'imap.mail.me.com', port:993, smtpHost:'smtp.mail.me.com', smtpPort:587, note:'Create an app-specific password at account.apple.com.' },
  fastmail: { label:'Fastmail', host:'imap.fastmail.com', port:993, smtpHost:'smtp.fastmail.com', smtpPort:465, note:'Create an App Password with IMAP/SMTP access in Fastmail Settings.' }
};
let state = { jobs: [], profile: {}, config: {}, tab: 'applied', statusFilter: '', q: '', sort: 'newest', qSearch: '', qPortal: '', imapPreset: 'gmail', editingProfile: false, editingAi: false, expanded: {} };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = j => APPLIED.includes(j.status) ? j.status : (j.status === 'Applied' ? 'Awaiting Response' : j.status);
const daysAgo = iso => { if (!iso) return 0; const ms = new Date(iso).getTime(); return isNaN(ms) ? 0 : Math.max(0, Math.floor((Date.now() - ms) / 86400000)); };
const isFollowUpDue = j => norm(j) === 'Awaiting Response' && daysAgo(j.appliedAt || j.createdAt) >= 7;

async function load() {
  const r = await fetch('/api/data').then(x => x.json());
  state.jobs = r.jobs || [];
  state.profile = r.profile || {};
  state.config = r.config || {};
  render();
}
async function post(url, body) {
  return fetch(url, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) }).then(x => x.json());
}
function fmtDate(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  return isNaN(d) ? '-' : d.toLocaleString('en-GB', { day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit', hour12:false });
}
function renderApplied() {
  const el = document.getElementById('tab-applied');
  const applied = state.jobs.filter(j => APPLIED.includes(j.status) || j.status === 'Applied' || j.appliedAt);
  const cnt = Object.fromEntries(APPLIED.map(k => [k, 0]));
  let followUpCnt = 0;
  let actionCnt = 0;
  applied.forEach(j => { const s = norm(j); cnt[s] = (cnt[s] || 0) + 1; if (isFollowUpDue(j)) followUpCnt += 1; if (j.actionNeeded) actionCnt += 1; });
  const list = applied.filter(j => {
    const s = norm(j);
    if (state.statusFilter === '__action') { if (!j.actionNeeded) return false; }
    else if (state.statusFilter === '__followup') { if (!isFollowUpDue(j)) return false; }
    else if (state.statusFilter === '__closed') { if (!['Not Selected','Closed / On Hold','Email Bounced'].includes(s)) return false; }
    else if (state.statusFilter && s !== state.statusFilter) return false;
    if (state.q && ![j.company, j.title, j.location, j.portal, j.outcomeReason, s].join(' ').toLowerCase().includes(state.q.toLowerCase())) return false;
    return true;
  }).sort((a, b) => {
    if (state.sort === 'company') return String(a.company||'').localeCompare(String(b.company||''));
    if (state.sort === 'score') return (b.matchScore||0) - (a.matchScore||0);
    return new Date(b.appliedAt || b.createdAt || 0) - new Date(a.appliedAt || a.createdAt || 0);
  });
  const rows = list.map(j => {
    const st = norm(j);
    const exp = Boolean(state.expanded[j.id]);
    const age = daysAgo(j.appliedAt || j.createdAt);
    const followBadge = st === 'Awaiting Response' && age >= 14
      ? ' <span class="chip overdue">Follow-up ' + age + 'd</span>'
      : (st === 'Awaiting Response' && age >= 7 ? ' <span class="chip due">Follow-up ' + age + 'd</span>' : '');
    const actionBadge = j.actionNeeded
      ? ' <span class="chip overdue">Action: ' + esc(j.actionType || 'reply') + (j.actionDeadline ? (' · due ' + esc(j.actionDeadline)) : '') + '</span>'
      : '';
    const main = '<tr class="ar-row">' +
      '<td class="lead" style="width:32%"><strong>' + esc(j.company) + '</strong><span class="sep">&middot;</span>' +
        (j.applyUrl ? '<a class="link" href="' + esc(j.applyUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(j.title) + ' &#8599;</a>' : esc(j.title)) +
        '<div class="meta">' + esc(j.location || '-') + ' &middot; ' + esc(j.portal || 'Portal') + followBadge + actionBadge + '</div></td>' +
      '<td data-label="Applied & Channel" style="width:20%"><strong>' + fmtDate(j.appliedAt || j.createdAt) + '</strong><div class="meta">' + esc(j.appliedVia || j.portal || 'Applied') + '</div></td>' +
      '<td data-label="Match" style="width:10%"><span class="badge">' + (j.matchScore || 80) + '%</span></td>' +
      '<td data-label="Status & Reason" style="width:24%"><select class="st-select" data-st="' + esc(j.id) + '">' +
        APPLIED.map(o => '<option value="' + esc(o) + '"' + (o === st ? ' selected' : '') + '>' + esc(o) + '</option>').join('') +
        '</select><div class="meta">' + esc(j.outcomeReason || (st === 'Awaiting Response' ? 'No email update yet' : '')) + '</div></td>' +
      '<td data-label="Actions" style="width:14%"><button class="btn" data-toggle="' + esc(j.id) + '">' + (exp ? 'Hide &#9652;' : 'More &#9662;') + '</button></td></tr>';
    if (!exp) return main;
    return main + '<tr class="drawer"><td colspan="5"><div class="drawer-grid">' +
      '<div class="box"><div class="box-t">Email Evidence' + (j.actionNeeded ? ' &middot; Action Needed' : '') + '</div>' + esc(j.actionNeeded ? (j.actionSummary || j.outcomeEmailSubject || 'Action requested') : (j.outcomeEmailSubject || 'No matched email yet.')) + '<div class="meta">' + esc(j.outcomeEmailSnippet || '') + '</div></div>' +
      '<div class="box"><div class="box-t">Notes / Date &amp; Reason</div>' +
        '<input style="width:100%;margin-bottom:6px" id="rsn-' + esc(j.id) + '" value="' + esc(j.outcomeReason || '') + '" placeholder="e.g. Interview lost on technical round"/>' +
        '<label class="meta" style="display:block;margin:0 0 3px">Interview / Assessment Date &amp; Time (optional — synced to Calendar)</label>' +
        '<input style="width:100%" type="datetime-local" id="idt-' + esc(j.id) + '" value="' + esc(j.interviewAt ? String(j.interviewAt).slice(0, 16) : '') + '"/>' +
        '<button class="btn primary" style="margin-top:6px" data-savereason="' + esc(j.id) + '">Save Date &amp; Notes</button></div>' +
      '<div class="box"><div class="box-t">Actions</div><div style="display:flex;gap:6px;flex-wrap:wrap">' +
        (j.actionNeeded ? '<button class="btn solid" data-actiondone="' + esc(j.id) + '">Mark Action Done</button>' : '') +
        (st === 'Awaiting Response' ? '<button class="btn primary" data-followup="' + esc(j.id) + '">Draft Follow-Up</button>' : '') +
        (j.tailoredPdfFile ? '<a class="btn" href="/api/cv/' + encodeURIComponent(j.tailoredPdfFile) + '" target="_blank" rel="noopener noreferrer">Tailored PDF &#8599;</a>' : '') +
        '<a class="btn" href="/api/calendar/' + encodeURIComponent(j.id) + '.ics">Add to Calendar (.ics)</a>' +
        '<button class="btn" data-back="' + esc(j.id) + '">Move back to Ready</button>' +
        '<button class="btn" data-del="' + esc(j.id) + '">Delete</button>' +
      '</div></div>' +
      '</div></td></tr>';
  }).join('');
  el.innerHTML =
    '<div class="row-between"><div><h2 class="title">Applied Roles &amp; Outcome Tracker</h2><p class="sub">All your applications in one responsive table. Works for any profession.</p></div>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" id="btn-sync">Sync Gmail Outcomes</button><button class="btn" id="btn-cal-sync">Sync Calendar</button><a class="btn" href="/api/calendar-all.ics">Calendar (.ics)</a><button class="btn" id="btn-csv">Export CSV</button></div></div>' +
    '<div class="kpis">' +
      [['','Total Applied',applied.length],['__action','Action Needed',actionCnt],['Awaiting Response','Awaiting',cnt['Awaiting Response']],['__followup','Follow-Up (7d+)',followUpCnt],['Interview','Interview',cnt.Interview],['__closed','Rejected / Closed',cnt['Not Selected']+cnt['Closed / On Hold']+cnt['Email Bounced']]]
      .map(([k,l,v]) => '<button class="kpi' + (state.statusFilter===k?' active':'') + '" data-sf="' + esc(k) + '"><div class="kpi-l">' + esc(l) + '</div><div class="kpi-v">' + v + '</div></button>').join('') +
    '</div>' +
    '<div class="toolbar"><input class="search" id="ar-q" placeholder="Search company, role, reason..." value="' + esc(state.q) + '"/>' +
    '<select id="ar-sort"><option value="newest">Newest</option><option value="score">Highest Match</option><option value="company">Company A-Z</option></select></div>' +
    '<div class="pills">' + ['','__action','__followup'].concat(APPLIED).map(k => '<button class="pill' + (state.statusFilter===k?' active':'') + '" data-sf="' + esc(k) + '">' + (k==='__action' ? ('Action Needed (' + actionCnt + ')') : (k==='__followup' ? ('Follow-Up Due (' + followUpCnt + ')') : (k||'All'))) + '</button>').join('') + '</div>' +
    '<div class="table-wrap"><table><thead><tr><th style="width:32%">Company &middot; Role</th><th style="width:20%">Applied &middot; Channel</th><th style="width:10%">Match</th><th style="width:24%">Status &middot; Reason</th><th style="width:14%">Actions</th></tr></thead><tbody>' +
    (rows || '<tr><td colspan="5" style="text-align:center;color:var(--muted);padding:24px">No applied roles yet. Add a role or run Discovery.</td></tr>') + '</tbody></table></div>';
  el.querySelector('#ar-sort').value = state.sort;
  el.querySelector('#ar-q').oninput = e => {
    const pos = e.target.selectionStart;
    state.q = e.target.value;
    renderApplied();
    const again = document.getElementById('ar-q');
    if (again) { again.focus(); if (pos != null) again.setSelectionRange(pos, pos); }
  };
  el.querySelector('#ar-sort').onchange = e => { state.sort = e.target.value; renderApplied(); };
  el.querySelector('#btn-sync').onclick = async e => {
    e.target.textContent = 'Syncing...';
    const r = await post('/api/sync-outcomes', {});
    alert(r.ok ? 'Synced ' + (r.totalScanned||0) + ' emails. Matched ' + (r.uniqueJobsMatched||0) + ' roles.' : (r.error || 'Sync failed'));
    load();
  };
  el.querySelector('#btn-cal-sync').onclick = async e => {
    const btn = e.target;
    btn.disabled = true; btn.textContent = 'Syncing...';
    const r = await post('/api/sync-calendar', {});
    btn.disabled = false; btn.textContent = 'Sync Calendar';
    if (!r.ok) { alert(r.error || 'Calendar sync not configured — see Settings → Calendar Sync.'); return; }
    const msg = (r.results || []).map(x => x.provider + ': ' + (x.created || x.upserted || 0) + ' added/updated' + (x.updated ? (', ' + x.updated + ' patched') : '') + (x.deleted ? (', ' + x.deleted + ' removed') : '')).join('\\n');
    alert('Calendar synced!\\n' + msg);
    load();
  };
  el.querySelector('#btn-csv').onclick = () => {
    const csv = ['Company,Role,Status,Reason,Portal,URL'].concat(applied.map(j => [j.company,j.title,norm(j),j.outcomeReason||'',j.portal||'',j.applyUrl||''].map(v => '"'+String(v||'').replace(/"/g,'""')+'"').join(','))).join('\\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], {type:'text/csv'})); a.download = 'applied_roles.csv'; a.click();
  };
}
function renderQueue() {
  const el = document.getElementById('tab-queue');
  const allReady = state.jobs.filter(j => j.status === 'Ready to Apply');
  const portals = Array.from(new Set(allReady.map(j => String(j.portal || 'Portal').trim()))).sort();
  const q = allReady.filter(j => {
    if (state.qPortal && String(j.portal || 'Portal').trim() !== state.qPortal) return false;
    if (state.qSearch && ![j.company, j.title, j.location, j.portal].join(' ').toLowerCase().includes(state.qSearch.toLowerCase())) return false;
    return true;
  });
  const srcBadge = (j) => {
    const hs = j.hiringSource || null;
    if (!hs || !hs.type) return '';
    if (hs.type === 'agency') return ' <span class="chip miss" title="' + esc((hs.reasons || []).join(', ')) + '">Agency / Recruiter</span>';
    if (hs.type === 'direct') return ' <span class="chip ok" title="' + esc((hs.reasons || []).join(', ')) + '">Direct Employer</span>';
    return '';
  };
  el.innerHTML = '<div class="row-between"><div><h2 class="title">Ready Queue (' + allReady.length + ')</h2><p class="sub">Jobs discovered from your config/profile.json keywords or added manually.</p></div>' +
    '<button class="btn solid" id="btn-disc">Run Discovery</button></div>' +
    '<div class="toolbar">' +
      '<input class="search" id="q-search" placeholder="Search company, role, location, or portal..." value="' + esc(state.qSearch) + '"/>' +
      '<select id="q-portal"><option value="">All Portals</option>' + portals.map(p => '<option value="' + esc(p) + '"' + (p === state.qPortal ? ' selected' : '') + '>' + esc(p) + '</option>').join('') + '</select>' +
      '<span class="toolbar-meta">' + q.length + ' ready</span>' +
    '</div>' +
    '<div class="table-wrap"><table><thead><tr><th style="width:45%">Company &middot; Role</th><th style="width:25%">Location &middot; Portal</th><th style="width:30%">Actions</th></tr></thead><tbody>' +
    (q.map(j => '<tr class="ar-row"><td class="lead"><strong>' + esc(j.company) + '</strong><span class="sep">&middot;</span><a class="link" href="' + esc(j.applyUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(j.title) + ' &#8599;</a>' + '<div class="meta">' + (j.matchScore ? 'Match: ' + esc(j.matchScore) + '%' : '') + srcBadge(j) + '</div></td>' +
      '<td data-label="Location">' + esc(j.location || '-') + ' &middot; ' + esc(j.portal || 'Portal') + '</td>' +
      '<td data-label="Actions"><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn primary" data-fill="' + esc(j.id) + '">Auto-Fill</button> <button class="btn" data-tailor="' + esc(j.id) + '">Cover Letter &amp; Email</button> <button class="btn" data-mark="' + esc(j.id) + '">Mark Applied</button> <button class="btn" data-del="' + esc(j.id) + '">Delete</button></div></td></tr>').join('') || '<tr><td colspan="3" style="text-align:center;color:var(--muted);padding:24px">No roles matching your filter. Set your keywords in My Profile and click Run Discovery, or use Add Job.</td></tr>') +
    '</tbody></table></div>';
  el.querySelector('#q-search').oninput = e => {
    const pos = e.target.selectionStart;
    state.qSearch = e.target.value;
    renderQueue();
    const again = document.getElementById('q-search');
    if (again) { again.focus(); if (pos != null) again.setSelectionRange(pos, pos); }
  };
  el.querySelector('#q-portal').onchange = e => { state.qPortal = e.target.value; renderQueue(); };
  el.querySelector('#btn-disc').onclick = async e => {
    e.target.textContent = 'Discovering...';
    const r = await post('/api/discover', {});
    e.target.textContent = 'Run Discovery';
    if (r.ok) {
      const src = (r.sources || []).map(s => s.error ? (s.source + ': err') : (s.source + ': ' + s.found)).join('\\n');
      alert('Added ' + r.addedCount + ' new role(s) from ' + (r.scannedCount || 0) + ' scanned.\\n\\n' + src);
    } else {
      alert(r.error || 'Discovery failed');
    }
    load();
  };
}
function renderAdd() {
  const el = document.getElementById('tab-add');
  el.innerHTML = '<h2 class="title">Add a Job Manually</h2><p class="sub">Works for <strong>any job</strong> — white-collar, blue-collar trades, warehouse, driving, retail, hospitality, care, or local ads. Paste the job description to get accurate match scoring, cover letters, and tailored PDF CVs.</p>' +
    '<form id="add-form" class="form-grid">' +
      '<div class="field"><label>Company / Shop / Employer *</label><input name="company" required/></div>' +
      '<div class="field"><label>Role Title *</label><input name="title" placeholder="e.g. Forklift Driver / Barista / HR Coordinator" required/></div>' +
      '<div class="field"><label>Location</label><input name="location" placeholder="City / Remote / Site"/></div>' +
      '<div class="field"><label>Portal / Source</label><input name="portal" placeholder="Indeed / Reed / LinkedIn / Gumtree / Local Ad"/></div>' +
      '<div class="field"><label>Application URL (optional)</label><input name="applyUrl" type="url" placeholder="https://..."/></div>' +
      '<div class="field"><label>Contact Email (optional — for direct email apply)</label><input name="contactEmail" type="email" placeholder="jobs@employer.com"/></div>' +
      '<div class="field" style="grid-column:1/-1"><label>Job Description (optional — paste text for match scoring &amp; tailored CV/cover letter)</label><textarea rows="5" name="description" placeholder="Paste shift hours, required licences/skills, responsibilities, pay rate..."></textarea></div>' +
      '<div style="grid-column:1/-1"><button class="btn solid" type="submit">Add to Queue</button></div>' +
    '</form>';
  el.querySelector('#add-form').onsubmit = async e => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    await post('/api/add-job', fd);
    state.tab = 'queue';
    load();
  };
}
function renderProfile() {
  const el = document.getElementById('tab-profile');
  const p = state.profile || {};
  const pref = p.preferences || {};
  const ans = p.answers || {};
  const links = p.links || {};
  const cv = p.cv || {};
  if (!state.editingProfile) {
    const rows = [
      ['Full Name', p.fullName || 'Not set'],
      ['Email', p.email || 'Not set'],
      ['Phone', p.phone || 'Not set'],
      ['Location', [p.city, p.postcode, p.country].filter(Boolean).join(', ') || 'Not set'],
      ['Search Location', pref.searchLocation || 'Not set'],
      ['Salary / Pay & Notice', [pref.salaryExpectation, pref.noticePeriod].filter(Boolean).join(' · ') || 'Not set'],
      ['Licences / Certifications', pref.certifications || 'Not set', true],
      ['Shift / Availability', pref.availability || 'Not set', true],
      ['Right to Work / Visa Note', pref.workAuthorizationNote || 'Not set', true],
      ['LinkedIn / Portfolio / GitHub', [links.linkedin, links.portfolio, links.github].filter(Boolean).join(' · ') || 'Not set', true],
      ['Master CV File', cv.masterFile || 'Not set'],
      ['Upload Filename', cv.uploadFilename || 'Not set'],
      ['Search Keywords', (pref.searchKeywords || []).join(', ') || 'Not set', true],
      ['Exclude Keywords', (pref.excludeKeywords || []).join(', ') || 'None', true],
      ['Custom RSS / Atom Feeds', (pref.rssFeeds || []).join(', ') || 'None', true],
      ['Personal Summary', ans.summary || 'Not set', true],
      ['Motivation Template', ans.motivation || 'Not set', true],
      ['Recent Project / Achievement', ans.recentProjectOrAchievement || 'Not set', true],
      ['Stakeholder / Client Example', ans.stakeholderExample || 'Not set', true],
    ];
    el.innerHTML =
      '<div class="row-between"><div><h2 class="title">My Profile &amp; Job Search Preferences</h2><p class="sub">Stored locally in <code>config/profile.json</code>. Click <strong>Edit Profile</strong> to update.</p></div>' +
      '<button class="btn primary" id="prof-edit-btn">Edit Profile</button></div>' +
      '<div class="kv-grid">' + rows.map(([k, v, full]) =>
        '<div class="kv' + (full ? ' full' : '') + '"><div class="kv-k">' + esc(k) + '</div><div class="kv-v" style="color:' + (v === 'Not set' ? 'var(--muted)' : 'var(--text)') + '">' + esc(v) + '</div></div>'
      ).join('') + '</div>';
    el.querySelector('#prof-edit-btn').onclick = () => { state.editingProfile = true; renderProfile(); };
    return;
  }
  el.innerHTML =
    '<div class="row-between"><div><h2 class="title">Edit My Profile &amp; Preferences</h2><p class="sub">Changes save locally to <code>config/profile.json</code>.</p></div>' +
    '<button class="btn" id="prof-cancel-top">Cancel</button></div>' +
    '<form id="prof-form" class="form-grid">' +
      '<div class="field"><label>Full Name</label><input name="fullName" value="' + esc(p.fullName||'') + '"/></div>' +
      '<div class="field"><label>Email</label><input name="email" type="email" value="' + esc(p.email||'') + '"/></div>' +
      '<div class="field"><label>Phone</label><input name="phone" value="' + esc(p.phone||'') + '"/></div>' +
      '<div class="field"><label>City</label><input name="city" value="' + esc(p.city||'') + '"/></div>' +
      '<div class="field"><label>Postal / ZIP Code</label><input name="postcode" value="' + esc(p.postcode||'') + '"/></div>' +
      '<div class="field"><label>Country</label><input name="country" value="' + esc(p.country||'') + '"/></div>' +
      '<div class="field"><label>LinkedIn URL</label><input name="linkedin" value="' + esc(links.linkedin||'') + '"/></div>' +
      '<div class="field"><label>Portfolio URL</label><input name="portfolio" value="' + esc(links.portfolio||'') + '"/></div>' +
      '<div class="field"><label>GitHub / Other URL</label><input name="github" value="' + esc(links.github||'') + '"/></div>' +
      '<div class="field"><label>Master CV File Path</label><input name="cvMasterFile" placeholder="cv/Your_Name_CV.pdf" value="' + esc(cv.masterFile||'') + '"/></div>' +
      '<div class="field"><label>Upload Filename</label><input name="cvUploadFilename" placeholder="Your_Name_CV.pdf" value="' + esc(cv.uploadFilename||'') + '"/></div>' +
      '<div class="field"><label>Search Location</label><input name="searchLocation" value="' + esc(pref.searchLocation||'') + '"/></div>' +
      '<div class="field"><label>Salary / Hourly Pay Expectation</label><input name="salaryExpectation" placeholder="e.g. £14/hr or £38,000" value="' + esc(pref.salaryExpectation||'') + '"/></div>' +
      '<div class="field"><label>Notice Period / Start Date</label><input name="noticePeriod" placeholder="e.g. Immediate / 2 weeks" value="' + esc(pref.noticePeriod||'') + '"/></div>' +
      '<div class="field" style="grid-column:1/-1"><label>Licences / Certifications (optional — CSCS, Forklift, Driving, DBS, Food Hygiene, SIA, First Aid)</label><input name="certifications" value="' + esc(pref.certifications||'') + '"/></div>' +
      '<div class="field" style="grid-column:1/-1"><label>Shift / Availability (optional — days, nights, weekends, part-time, flexible)</label><input name="availability" value="' + esc(pref.availability||'') + '"/></div>' +
      '<div class="field" style="grid-column:1/-1"><label>Right to Work / Visa Note</label><input name="workAuthorizationNote" placeholder="e.g. Full right to work in the UK" value="' + esc(pref.workAuthorizationNote||'') + '"/></div>' +
      '<div class="field" style="grid-column:1/-1"><label>Search Keywords (comma-separated, any field/role)</label><input name="searchKeywords" value="' + esc((pref.searchKeywords||[]).join(', ')) + '"/></div>' +
      '<div class="field" style="grid-column:1/-1"><label>Exclude Keywords (comma-separated)</label><input name="excludeKeywords" value="' + esc((pref.excludeKeywords||[]).join(', ')) + '"/></div>' +
      '<div class="field" style="grid-column:1/-1"><label>Custom RSS / Atom Feeds (optional, comma-separated URLs — e.g. Google Alerts RSS for local jobs)</label><input name="rssFeeds" placeholder="https://www.google.com/alerts/feeds/..." value="' + esc((pref.rssFeeds||[]).join(', ')) + '"/></div>' +
      '<div class="field" style="grid-column:1/-1"><label>Personal Summary (used on open-ended text fields)</label><textarea rows="3" name="summary">' + esc(ans.summary||'') + '</textarea></div>' +
      '<div class="field" style="grid-column:1/-1"><label>Motivation Template (supports {company} and {role})</label><textarea rows="2" name="motivation">' + esc(ans.motivation||'') + '</textarea></div>' +
      '<div class="field" style="grid-column:1/-1"><label>Recent Project / Achievement</label><textarea rows="3" name="recentProjectOrAchievement">' + esc(ans.recentProjectOrAchievement||'') + '</textarea></div>' +
      '<div class="field" style="grid-column:1/-1"><label>Stakeholder / Client Example</label><textarea rows="2" name="stakeholderExample">' + esc(ans.stakeholderExample||'') + '</textarea></div>' +
      '<div style="grid-column:1/-1;display:flex;gap:8px;flex-wrap:wrap;"><button class="btn solid" type="submit">Save Profile</button><button class="btn" type="button" id="prof-cancel-btn">Cancel</button></div>' +
    '</form>';
  el.querySelector('#prof-cancel-top').onclick = () => { state.editingProfile = false; renderProfile(); };
  el.querySelector('#prof-cancel-btn').onclick = () => { state.editingProfile = false; renderProfile(); };
  el.querySelector('#prof-form').onsubmit = async e => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target).entries());
    await post('/api/profile', fd);
    state.editingProfile = false;
    alert('Profile saved to config/profile.json');
    load();
  };
}
function formatAttemptsHtml(attempts) {
  const skipped = (attempts || []).filter(a => a && a.status && a.status !== 'ok');
  if (!skipped.length) return '';
  return '<div style="margin-top:6px;padding:7px 10px;border:1px solid rgba(245,158,11,.45);background:rgba(245,158,11,.08);border-radius:8px;font-size:11.5px;color:#fbbf24">' +
    '<strong>Provider failover:</strong> ' + skipped.map(a => esc(a.provider + ' → ' + a.status)).join(' · ') +
  '</div>';
}
function closeModal() { document.getElementById('modal-bg').classList.remove('open'); }
function openTailorModal(job, draft, isFollowUp = false) {
  const bg = document.getElementById('modal-bg');
  const card = document.getElementById('modal-card');
  const matched = (draft.matched || []).map(k => '<span class="chip ok">' + esc(k) + '</span>').join('');
  const missing = (draft.missing || []).map(k => '<span class="chip miss">' + esc(k) + '</span>').join('');
  const pdfLink = job.tailoredPdfFile ? '<a class="btn" id="m-open-pdf" href="/api/cv/' + encodeURIComponent(job.tailoredPdfFile) + '" target="_blank" rel="noopener noreferrer">Open Tailored PDF &#8599;</a>' : '';
  card.innerHTML =
    '<div class="row-between"><div><h2 class="title" style="margin:0">' + esc(job.company) + ' &middot; ' + esc(job.title) + '</h2>' +
    '<p class="sub" style="margin:2px 0 0">' + (isFollowUp ? 'Follow-up email draft' : ('Match score: <strong>' + esc(draft.score) + '%</strong> &middot; Generator: <code>' + esc(draft.provider) + '</code>')) + '</p></div>' +
    '<button class="btn" id="m-close">Close</button></div>' +
    (isFollowUp ? '' : formatAttemptsHtml(draft.aiAttempts)) +
    (isFollowUp ? '' : '<div style="margin-bottom:10px">' + (matched || '<span class="meta">Add keywords in My Profile to improve match scoring.</span>') + missing + '</div>') +
    '<div class="field"><label>' + (isFollowUp ? 'Follow-Up Email Draft' : 'Cover Letter / Email Draft (edit before sending)') + '</label><textarea id="m-body" rows="10">' + esc(draft.coverLetter || '') + '</textarea></div>' +
    '<div class="form-grid" style="margin-top:10px">' +
      '<div class="field"><label>Recipient Email (optional direct apply)</label><input id="m-to" type="email" value="' + esc(job.contactEmail || '') + '" placeholder="hiring@company.com"/></div>' +
      '<div class="field"><label>Email Subject</label><input id="m-subj" value="' + esc((isFollowUp ? 'Following up: ' : 'Application: ') + job.title) + '"/></div>' +
    '</div>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' +
      '<button class="btn" id="m-copy">Copy Draft</button>' +
      (isFollowUp ? '' : '<button class="btn primary" id="m-pdf">Generate Tailored PDF CV</button>') +
      (isFollowUp ? '' : '<button class="btn" id="m-prep">Prep &amp; Q&amp;A</button>') +
      pdfLink +
      '<button class="btn solid" id="m-send">Send via SMTP' + (isFollowUp ? '' : ' (attaches CV)') + '</button>' +
    '</div>' +
    '<div id="m-status" class="meta" style="margin-top:6px"></div>' +
    '<div id="m-prep-box" style="margin-top:10px"></div>';
  bg.classList.add('open');
  card.querySelector('#m-close').onclick = closeModal;
  card.querySelector('#m-copy').onclick = () => { navigator.clipboard?.writeText(card.querySelector('#m-body').value); card.querySelector('#m-copy').textContent = 'Copied!'; };
  const prepBtn = card.querySelector('#m-prep');
  if (prepBtn) {
    prepBtn.onclick = async () => {
      prepBtn.textContent = 'Preparing...';
      prepBtn.disabled = true;
      const box = card.querySelector('#m-prep-box');
      const r = await post('/api/prep', { id: job.id });
      prepBtn.disabled = false;
      prepBtn.textContent = 'Refresh Prep & Q&A';
      if (!r.ok) { box.innerHTML = '<div class="meta">' + esc(r.error || 'Could not generate prep.') + '</div>'; return; }
      const qa = (r.screeningAnswers || []).map(x => '<div style="margin-bottom:8px"><strong>' + esc(x.question) + '</strong><div class="meta" style="margin-top:2px;color:#d7e2dc">' + esc(x.answer) + '</div></div>').join('');
      const tips = (r.interviewPrep || []).map(t => '<li>' + esc(t) + '</li>').join('');
      box.innerHTML = '<div class="box"><div class="box-t">Screening Q&amp;A &amp; Interview Prep (' + esc(r.provider) + ')</div>' + formatAttemptsHtml(r.aiAttempts) + qa + (tips ? '<ul style="margin:6px 0 0 18px;padding:0;font-size:12px">' + tips + '</ul>' : '') + '</div>';
    };
  }
  const pdfBtn = card.querySelector('#m-pdf');
  if (pdfBtn) {
    pdfBtn.onclick = async () => {
      pdfBtn.textContent = 'Generating PDF...';
      pdfBtn.disabled = true;
      const st = card.querySelector('#m-status');
      const r = await post('/api/tailor-pdf', { id: job.id });
      pdfBtn.disabled = false;
      pdfBtn.textContent = 'Regenerate Tailored PDF CV';
      if (r.ok) {
        job.tailoredPdfFile = r.fileName;
        const extra = r.provider ? (' (' + esc(r.provider) + (r.rejectedHallucinations ? ', blocked ' + r.rejectedHallucinations + ' unverified metric' : '') + ')') : '';
        st.innerHTML = 'Saved tailored PDF: <a class="link" href="/api/cv/' + encodeURIComponent(r.fileName) + '" target="_blank" rel="noopener noreferrer">' + esc(r.fileName) + ' &#8599;</a>' + extra + formatAttemptsHtml(r.aiAttempts);
        load();
      } else {
        st.textContent = r.error || 'Could not generate PDF.';
      }
    };
  }
  card.querySelector('#m-send').onclick = async () => {
    const to = card.querySelector('#m-to').value.trim();
    const subject = card.querySelector('#m-subj').value.trim();
    const body = card.querySelector('#m-body').value.trim();
    if (!to) { alert('Enter a recipient email address first.'); return; }
    if (!confirm('Send this email to ' + to + '?\\n\\nReminder: verify recipient, Agency vs Direct wording, and factual accuracy before sending. You are solely responsible for submitted content.')) return;
    card.querySelector('#m-send').textContent = 'Sending...';
    const r = await post('/api/email-apply', { jobId: job.id, to, subject, body, attachCv: !isFollowUp });
    if (r.ok) { alert('Sent to ' + to + '!'); closeModal(); load(); }
    else { alert(r.error || 'Could not send email.'); card.querySelector('#m-send').textContent = 'Send via SMTP'; }
  };
}
function renderInsights() {
  const el = document.getElementById('tab-insights');
  const applied = state.jobs.filter(j => APPLIED.includes(j.status) || j.status === 'Applied' || j.appliedAt);
  const total = applied.length;
  const replied = applied.filter(j => ['Interview','Assessment','Offer','Interview Lost','Not Selected'].includes(norm(j))).length;
  const interviews = applied.filter(j => ['Interview','Offer','Interview Lost'].includes(norm(j))).length;
  const closed = applied.filter(j => norm(j) === 'Closed / On Hold').length;
  const bounced = applied.filter(j => norm(j) === 'Email Bounced').length;
  const pct = (n, d) => d ? Math.round((n / d) * 100) : 0;

  const byPortal = new Map();
  applied.forEach(j => {
    const k = String(j.portal || 'Unknown').trim();
    const row = byPortal.get(k) || { total: 0, replies: 0, interviews: 0 };
    row.total += 1;
    const s = norm(j);
    if (['Interview','Assessment','Offer','Interview Lost','Not Selected'].includes(s)) row.replies += 1;
    if (['Interview','Offer','Interview Lost'].includes(s)) row.interviews += 1;
    byPortal.set(k, row);
  });
  const portalRows = [...byPortal.entries()].sort((a, b) => b[1].total - a[1].total).map(([name, r]) => {
    const rate = pct(r.replies, r.total);
    return '<div class="bar-row"><div><strong>' + esc(name) + '</strong></div>' +
      '<div class="bar-track"><div class="bar-fill' + (r.interviews > 0 ? ' ok' : '') + '" style="width:' + Math.max(rate, r.total ? 4 : 0) + '%"></div></div>' +
      '<div style="text-align:right;font-variant-numeric:tabular-nums">' + rate + '% (' + r.replies + '/' + r.total + ')' + (r.interviews ? ' &middot; ' + r.interviews + ' int' : '') + '</div></div>';
  }).join('');

  const byKw = new Map();
  applied.forEach(j => {
    const s = norm(j);
    const pos = ['Interview','Assessment','Offer'].includes(s);
    (j.matchedKeywords || []).forEach(kw => {
      const row = byKw.get(kw) || { total: 0, pos: 0 };
      row.total += 1;
      if (pos) row.pos += 1;
      byKw.set(kw, row);
    });
  });
  const kwRows = [...byKw.entries()].sort((a, b) => b[1].pos - a[1].pos || b[1].total - a[1].total).slice(0, 10).map(([kw, r]) => {
    const rate = pct(r.pos, r.total);
    return '<div class="bar-row"><div><strong>' + esc(kw) + '</strong></div>' +
      '<div class="bar-track"><div class="bar-fill' + (r.pos > 0 ? ' ok' : '') + '" style="width:' + Math.max(rate, 4) + '%"></div></div>' +
      '<div style="text-align:right;font-variant-numeric:tabular-nums">' + r.pos + '/' + r.total + ' positive</div></div>';
  }).join('');

  el.innerHTML =
    '<h2 class="title">Response-Rate Insights</h2>' +
    '<p class="sub">See which job boards and keywords convert into replies and interviews. Closed/On Hold roles are separated from personal rejections.</p>' +
    '<div class="kpis">' +
      [['Total Applied', total],['Response Rate', pct(replied, total) + '%'],['Interview Rate', pct(interviews, total) + '%'],['Replies', replied],['Closed / On Hold', closed],['Bounced Emails', bounced]]
        .map(([l, v]) => '<div class="kpi" style="cursor:default"><div class="kpi-l">' + esc(l) + '</div><div class="kpi-v">' + esc(v) + '</div></div>').join('') +
    '</div>' +
    '<div class="ins-grid">' +
      '<div class="box"><div class="box-t">Response Rate by Job Board / Portal</div>' + (portalRows || '<p class="meta">No applied roles yet — stats appear as you apply and sync replies.</p>') + '</div>' +
      '<div class="box"><div class="box-t">Top Matched Keywords (Positive Outcomes)</div>' + (kwRows || '<p class="meta">Run Discovery or Tailoring to populate matched keywords.</p>') + '</div>' +
    '</div>';
}
function renderSettings() {
  const el = document.getElementById('tab-settings');
  const c = state.config || {};
  const preset = IMAP_PRESETS[state.imapPreset] || IMAP_PRESETS.gmail;
  const snippet = 'GMAIL_USER=you@example.com\\nGMAIL_APP_PASSWORD=your_app_password\\nIMAP_HOST=' + preset.host + '\\nIMAP_PORT=' + preset.port + '\\nSMTP_HOST=' + preset.smtpHost + '\\nSMTP_PORT=' + preset.smtpPort;
  const baseUrl = window.location.origin;
  const bmCode = "javascript:(()=>{const u=location.href,t=document.title,h=location.hostname.replace(/^www\\\\./,'');fetch('" + baseUrl + "/api/add-job',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({company:h,title:t,portal:h,applyUrl:u})}).then(r=>r.ok?alert('Saved to Local JobAgent!'):alert('Could not save job.')).catch(()=>alert('Start Local JobAgent on " + baseUrl + " first.'));})();";
  const rows = [
    ['Email / IMAP Status', c.imapConfigured ? 'Configured (' + c.imapHost + ':' + c.imapPort + ')' : 'Not set — add credentials in .env.local'],
    ['SMTP Email Apply', c.smtpConfigured ? 'Configured (daily cap: ' + c.dailyLimit + ')' : 'Not set — add SMTP / App Password in .env.local'],
    ['Master CV File', c.cvFound ? 'Found in cv/ folder' : 'Missing — add your PDF in cv/ and set path in My Profile'],
    ['Active AI Fallback Chain', c.aiProvider || 'local-deterministic ($0 offline)'],
    ['Server Binding', c.hostLabel || '127.0.0.1 (local only)'],
    ['Sync Lookback', c.syncSince || 'Rolling 90 days'],
  ];
  const aiPrefs = c.aiPrefs || {};
  const catalog = c.aiCatalog || {};
  const depMap = c.aiDeprecatedModels || {};
  const liveModels = c.aiLiveModels || null;
  const aiWarnings = c.aiWarnings || [];
  const order = aiPrefs.order || [];
  const tiers = aiPrefs.taskTiers || { coverLetter: 'fast', cv: 'strong', prep: 'strong' };
  const models = aiPrefs.models || {};
  const warningsHtml = aiWarnings.length
    ? '<div id="ai-warnings-box" style="margin-bottom:10px;padding:10px 12px;border:1px solid rgba(245,158,11,.5);background:rgba(245,158,11,.08);border-radius:8px;font-size:12px">' +
        '<div style="font-weight:700;color:#fbbf24;margin-bottom:6px">Model Deprecation / Availability Warning (' + aiWarnings.length + ')</div>' +
        aiWarnings.map((w, idx) =>
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:4px">' +
            '<span><strong>' + esc(w.provider + ':' + w.model) + '</strong> (' + esc(w.tier) + ') — ' + esc(w.reason) + '</span>' +
            (w.replacement ? '<button type="button" class="btn" data-ai-swap="' + idx + '" style="padding:3px 9px;font-size:11px;border-color:rgba(245,158,11,.6);color:#fbbf24">Use ' + esc(w.replacement) + '</button>' : '') +
          '</div>'
        ).join('') +
      '</div>'
    : '';
  const mergedPresets = (pk, info) => {
    const live = liveModels && liveModels.providers && liveModels.providers[pk] && liveModels.providers[pk].ok ? liveModels.providers[pk].models : [];
    const seen = new Set();
    const out = [];
    for (const m of [...(info.presets || []), ...live]) {
      if (m && !seen.has(m)) { seen.add(m); out.push(m); }
    }
    return { list: out, liveCount: live.length, liveErr: liveModels && liveModels.providers && liveModels.providers[pk] && !liveModels.providers[pk].ok ? liveModels.providers[pk].error : '' };
  };
  const aiSummaryHtml = '<div class="box" style="margin-bottom:14px">' +
    '<div class="row-between" style="margin-bottom:8px;align-items:center;gap:8px">' +
      '<div><div class="box-t" style="margin:0">AI Routing &amp; Per-Task Model Selection (Non-Secret)</div>' +
      '<div class="meta" style="margin-top:2px">Defaults verified: ' + esc(c.aiCatalogVerified || '2026-12-23') + (liveModels && liveModels.fetchedAt ? (' · Live models fetched ' + esc(new Date(liveModels.fetchedAt).toLocaleTimeString())) : '') + '</div></div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
        '<button class="btn" id="btn-ai-refresh">Refresh Models</button>' +
        '<button class="btn" id="btn-ai-test">Test AI Routing</button>' +
        (state.editingAi
          ? '<button class="btn" id="btn-ai-cancel-top">Cancel</button>'
          : '<button class="btn primary" id="btn-ai-edit">Edit AI Routing</button>') +
      '</div>' +
    '</div>' +
    warningsHtml +
    '<div id="ai-test-out" class="meta" style="margin-bottom:8px"></div>' +
    (!state.editingAi
      ? '<div class="kv-grid" style="margin:0">' +
          '<div class="kv full"><div class="kv-k">Fallback Order (on HTTP 429 / 404 / error / timeout)</div><div class="kv-v">' + esc(order.join(' → ') || 'default') + ' → local-deterministic</div></div>' +
          '<div class="kv"><div class="kv-k">Cover Letter Tier</div><div class="kv-v">' + esc((tiers.coverLetter || 'fast').toUpperCase()) + '</div></div>' +
          '<div class="kv"><div class="kv-k">Tailored PDF CV Tier</div><div class="kv-v">' + esc((tiers.cv || 'strong').toUpperCase()) + '</div></div>' +
          '<div class="kv"><div class="kv-k">Prep &amp; Q&amp;A Tier</div><div class="kv-v">' + esc((tiers.prep || 'strong').toUpperCase()) + '</div></div>' +
          '<div class="kv"><div class="kv-k">Configured Keys</div><div class="kv-v">' + esc((c.configuredAiCount || 0) + ' provider(s) active') + '</div></div>' +
        '</div>'
      : '<form id="ai-routing-form">' +
          '<div class="field" style="margin-bottom:10px"><label>Provider Fallback Order (comma-separated: ollama, openai, anthropic, openrouter, groq, gemini)</label>' +
            '<input id="ai-order-in" value="' + esc(order.join(', ')) + '"/></div>' +
          '<div class="drawer-grid" style="margin-bottom:10px">' +
            [['coverLetter','Cover Letter'],['cv','Tailored PDF CV'],['prep','Prep & Q&A']].map(([tk, lbl]) =>
              '<div class="field"><label>' + lbl + ' Model Tier</label><select id="ai-tier-' + tk + '">' +
                '<option value="fast"' + ((tiers[tk]||'fast')==='fast'?' selected':'') + '>Fast (low tokens / quota)</option>' +
                '<option value="strong"' + ((tiers[tk]||'fast')==='strong'?' selected':'') + '>Strong (higher quality)</option>' +
              '</select></div>'
            ).join('') +
          '</div>' +
          '<div class="kv-grid" style="margin-bottom:10px">' +
            Object.entries(catalog).map(([pk, info]) => {
              const fm = (models[pk] && models[pk].fast) || '';
              const sm = (models[pk] && models[pk].strong) || '';
              const dl = 'dl-' + pk;
              const mp = mergedPresets(pk, info);
              const badge = mp.liveCount ? (' <span class="chip ok" style="font-size:10px;margin-left:4px">' + mp.liveCount + ' live</span>') : (mp.liveErr ? (' <span class="chip miss" style="font-size:10px;margin-left:4px" title="' + esc(mp.liveErr) + '">offline/err</span>') : '');
              return '<div class="box"><div class="box-t" style="display:flex;align-items:center;justify-content:space-between"><span>' + esc(info.label || pk) + '</span><span data-ai-live-badge="' + pk + '">' + badge + '</span></div>' +
                '<datalist id="' + dl + '">' + mp.list.map(m => '<option value="' + esc(m) + '"></option>').join('') + '</datalist>' +
                '<div class="form-grid">' +
                  '<div class="field"><label>Fast model</label><input list="' + dl + '" data-ai-model="' + pk + ':fast" placeholder="' + esc(info.fast) + '" value="' + esc(fm) + '"/></div>' +
                  '<div class="field"><label>Strong model</label><input list="' + dl + '" data-ai-model="' + pk + ':strong" placeholder="' + esc(info.strong) + '" value="' + esc(sm) + '"/></div>' +
                '</div>' +
                '<div class="meta" data-ai-warn="' + pk + '" style="color:#fbbf24;margin-top:4px"></div></div>';
            }).join('') +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="submit" class="btn solid">Save AI Routing</button><button type="button" class="btn" id="btn-ai-cancel">Cancel</button></div>' +
        '</form>') +
  '</div>';
  el.innerHTML =
    '<div class="row-between"><div><h2 class="title">Settings, AI Routing, Email Presets &amp; Bookmarklet</h2><p class="sub">Read-only secret status from <code>.env.local</code>. Raw passwords and API keys are never exposed in the browser.</p></div>' +
    '<button class="btn primary" id="btn-test-imap">Test IMAP Connection</button></div>' +
    '<div class="kv-grid">' + rows.map(([k, v]) =>
      '<div class="kv"><div class="kv-k">' + esc(k) + '</div><div class="kv-v" style="color:' + (/^Configured|^Found/.test(v) ? '#4ade80' : (/^Not set|^Missing/.test(v) ? 'var(--muted)' : 'var(--text)')) + '">' + esc(v) + '</div></div>'
    ).join('') + '</div>' +
    '<div id="imap-test-out" class="meta" style="margin-bottom:14px"></div>' +
    aiSummaryHtml +
    '<div class="box" style="margin-bottom:14px">' +
      '<div class="row-between" style="margin-bottom:8px;align-items:center;gap:8px">' +
        '<div><div class="box-t" style="margin:0">Calendar Sync &amp; Live .ics Feed (Non-Secret)</div>' +
        '<div class="meta" style="margin-top:2px">See <code>CALENDAR_SYNC_GUIDE.md</code> for step-by-step Google Calendar OAuth &amp; iCloud/Fastmail/Nextcloud CalDAV setup.</div></div>' +
        '<button class="btn primary" id="btn-test-cal">Test Calendar Sync</button>' +
      '</div>' +
      '<div class="kv-grid" style="margin:0">' +
        '<div class="kv"><div class="kv-k">Google Calendar API</div><div class="kv-v" style="color:' + (c.calendar && c.calendar.googleConfigured ? '#4ade80' : 'var(--muted)') + '">' + (c.calendar && c.calendar.googleConfigured ? ('Configured (' + esc(c.calendar.googleCalendarId || 'primary') + ')') : 'Not set — add OAuth keys in .env.local') + '</div></div>' +
        '<div class="kv"><div class="kv-k">CalDAV (iCloud / Fastmail / Nextcloud)</div><div class="kv-v" style="color:' + (c.calendar && c.calendar.caldavConfigured ? '#4ade80' : 'var(--muted)') + '">' + (c.calendar && c.calendar.caldavConfigured ? ('Configured (' + esc(c.calendar.caldavHost || 'CalDAV') + ')') : 'Not set — add CALDAV_* in .env.local') + '</div></div>' +
        '<div class="kv full"><div class="kv-k">Live Subscribable .ics Feed URL (Apple Calendar / Outlook / Thunderbird)</div>' +
          '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:4px">' +
            '<code style="word-break:break-all;font-size:11.5px;flex:1 1 240px">' + esc(c.calendarFeedUrl || '') + '</code>' +
            '<button class="btn" id="btn-copy-calfeed">Copy Feed URL</button>' +
          '</div>' +
          '<div class="meta" style="margin-top:4px">Keep this token private. Google Calendar &ldquo;From URL&rdquo; cannot reach <code>127.0.0.1</code> — use Google Calendar API above or one-time <code>Calendar (.ics)</code> export.</div>' +
        '</div>' +
      '</div>' +
      '<div id="cal-test-out" class="meta" style="margin-top:6px"></div>' +
    '</div>' +
    '<div class="ins-grid">' +
      '<div class="box"><div class="box-t">Email Provider Presets (IMAP &amp; SMTP)</div>' +
        '<select id="imap-preset-sel" style="width:100%;margin-bottom:6px">' + Object.entries(IMAP_PRESETS).map(([k, p]) => '<option value="' + k + '"' + (k === state.imapPreset ? ' selected' : '') + '>' + esc(p.label) + '</option>').join('') + '</select>' +
        '<div class="meta">' + esc(preset.note) + '</div>' +
        '<pre class="code-pre" id="imap-snippet">' + esc(snippet) + '</pre>' +
        '<button class="btn" id="btn-copy-snippet">Copy .env.local Snippet</button>' +
      '</div>' +
      '<div class="box"><div class="box-t">One-Click &ldquo;Save Job&rdquo; Bookmarklet</div>' +
        '<p class="meta" style="margin:0 0 8px">Drag the button below to your browser&rsquo;s bookmarks bar. Click it on any job posting to clip it into Ready Queue immediately.</p>' +
        '<a class="btn solid" id="bm-link" href="' + esc(bmCode) + '">+ Save to Local JobAgent</a>' +
        '<pre class="code-pre">' + esc(bmCode.slice(0, 140)) + '...</pre>' +
      '</div>' +
    '</div>';
  el.querySelector('#btn-test-imap').onclick = async e => {
    e.target.textContent = 'Testing...';
    const out = el.querySelector('#imap-test-out');
    const r = await post('/api/test-imap', {});
    e.target.textContent = 'Test IMAP Connection';
    out.textContent = r.ok ? 'Connected! Scanned ' + (r.totalScanned || 0) + ' emails (dry run — no files changed).' : ('Connection failed: ' + (r.error || 'Check .env.local'));
    out.style.color = r.ok ? '#4ade80' : '#f87171';
  };
  el.querySelector('#imap-preset-sel').onchange = e => { state.imapPreset = e.target.value; renderSettings(); };
  el.querySelector('#btn-copy-snippet').onclick = e => { navigator.clipboard?.writeText(snippet); e.target.textContent = 'Copied!'; };
  const copyCalFeed = el.querySelector('#btn-copy-calfeed');
  if (copyCalFeed) copyCalFeed.onclick = e => { navigator.clipboard?.writeText(c.calendarFeedUrl || ''); e.target.textContent = 'Copied!'; };
  const testCalBtn = el.querySelector('#btn-test-cal');
  if (testCalBtn) testCalBtn.onclick = async () => {
    const out = el.querySelector('#cal-test-out');
    testCalBtn.disabled = true; testCalBtn.textContent = 'Testing...';
    const r = await post('/api/test-calendar', {});
    testCalBtn.disabled = false; testCalBtn.textContent = 'Test Calendar Sync';
    if (!r.ok) { out.style.color = '#fbbf24'; out.textContent = r.error || 'Not configured yet.'; return; }
    out.style.color = '#4ade80';
    out.textContent = 'Calendar sync OK (dry run): ' + (r.results || []).map(x => x.provider + ' (' + x.planned + ' event(s) queued)').join(' · ');
  };
  el.querySelector('#bm-link').onclick = e => { e.preventDefault(); alert('Drag this button to your bookmarks bar instead of clicking it here.'); };
  const applyLiveDatalists = (payload) => {
    if (!payload || !payload.providers) return;
    state.config.aiLiveModels = payload;
    Object.entries(payload.providers).forEach(([pk, info]) => {
      const dl = el.querySelector('#dl-' + pk);
      const badgeEl = el.querySelector('[data-ai-live-badge="' + pk + '"]');
      if (badgeEl) {
        badgeEl.innerHTML = info.ok
          ? '<span class="chip ok" style="font-size:10px;margin-left:4px">' + info.count + ' live</span>'
          : '<span class="chip miss" style="font-size:10px;margin-left:4px" title="' + esc(info.error || 'Error') + '">err</span>';
      }
      if (dl && info.ok && Array.isArray(info.models)) {
        const base = (catalog[pk] && catalog[pk].presets) || [];
        const seen = new Set();
        const merged = [];
        for (const m of [...base, ...info.models]) { if (m && !seen.has(m)) { seen.add(m); merged.push(m); } }
        dl.innerHTML = merged.map(m => '<option value="' + esc(m) + '"></option>').join('');
      }
    });
  };
  const checkInlineWarns = () => {
    el.querySelectorAll('[data-ai-warn]').forEach(box => {
      const pk = box.getAttribute('data-ai-warn');
      const liveEntry = state.config.aiLiveModels && state.config.aiLiveModels.providers && state.config.aiLiveModels.providers[pk];
      const msgs = [];
      ['fast','strong'].forEach(tk => {
        const inp = el.querySelector('[data-ai-model="' + pk + ':' + tk + '"]');
        if (!inp) return;
        const val = (inp.value.trim() || (catalog[pk] && catalog[pk][tk]) || '');
        if (depMap[val]) msgs.push(tk + ': ' + val + ' — ' + depMap[val].reason + ' Use ' + depMap[val].replacement);
        else if (liveEntry && liveEntry.ok && liveEntry.models && liveEntry.models.length && !liveEntry.models.includes(val)) msgs.push(tk + ': ' + val + ' not found in live /models list');
      });
      box.textContent = msgs.join(' | ');
    });
  };
  el.querySelectorAll('[data-ai-swap]').forEach(btn => {
    btn.onclick = async () => {
      const w = aiWarnings[Number(btn.getAttribute('data-ai-swap'))];
      if (!w || !w.replacement) return;
      const nextModels = JSON.parse(JSON.stringify(models || {}));
      nextModels[w.provider] = nextModels[w.provider] || {};
      nextModels[w.provider][w.tier] = w.replacement;
      btn.disabled = true;
      btn.textContent = 'Updating...';
      const r = await post('/api/ai-config', { order, taskTiers: tiers, models: nextModels });
      if (r.ok) load();
      else alert(r.error || 'Could not update model.');
    };
  });
  const refreshBtn = el.querySelector('#btn-ai-refresh');
  if (refreshBtn) refreshBtn.onclick = async () => {
    const out = el.querySelector('#ai-test-out');
    refreshBtn.disabled = true;
    refreshBtn.textContent = 'Loading...';
    const r = await post('/api/ai-models', {});
    refreshBtn.disabled = false;
    refreshBtn.textContent = 'Refresh Models';
    if (!r.ok) { out.style.color = '#f87171'; out.textContent = r.error || 'Could not fetch live models.'; return; }
    const entries = Object.entries(r.providers || {});
    if (!entries.length) { out.style.color = 'var(--muted)'; out.textContent = 'No AI provider keys configured in .env.local yet.'; return; }
    out.style.color = '#4ade80';
    out.textContent = 'Models fetched: ' + entries.map(([pk, info]) => pk + (info.ok ? (' (' + info.count + ' live)') : (' (error: ' + info.error + ')'))).join(' · ');
    if (state.editingAi) { applyLiveDatalists(r); checkInlineWarns(); }
    else load();
  };
  const testAiBtn = el.querySelector('#btn-ai-test');
  if (testAiBtn) testAiBtn.onclick = async () => {
    const out = el.querySelector('#ai-test-out');
    testAiBtn.disabled = true;
    testAiBtn.textContent = 'Testing...';
    const r = await post('/api/test-ai', {});
    testAiBtn.disabled = false;
    testAiBtn.textContent = 'Test AI Routing';
    if (!r.ok) { out.style.color = '#f87171'; out.textContent = r.error || 'Test failed.'; return; }
    if (!r.results || !r.results.length) { out.style.color = 'var(--muted)'; out.textContent = 'No AI providers configured — running in $0 offline mode.'; return; }
    out.style.color = 'var(--text)';
    out.innerHTML = r.results.map(x => {
      const col = x.ok ? (x.warning ? '#fbbf24' : '#4ade80') : '#f87171';
      return '<div style="color:' + col + ';margin-top:2px">' + esc((x.ok ? 'OK' : 'FAIL') + ' · ' + x.provider + ':' + x.model + ' (' + x.latencyMs + 'ms) — ' + x.status + (x.warning ? (' ⚠ ' + x.warning) : '')) + '</div>';
    }).join('');
  };
  const editAiBtn = el.querySelector('#btn-ai-edit');
  if (editAiBtn) editAiBtn.onclick = async () => {
    state.editingAi = true;
    renderSettings();
    if ((c.configuredAiCount || 0) > 0 && !c.aiLiveModels) {
      const r = await post('/api/ai-models', {});
      if (r.ok && state.editingAi) { applyLiveDatalists(r); checkInlineWarns(); }
    }
  };
  const cancelTop = el.querySelector('#btn-ai-cancel-top');
  if (cancelTop) cancelTop.onclick = () => { state.editingAi = false; renderSettings(); };
  const cancelBtn = el.querySelector('#btn-ai-cancel');
  if (cancelBtn) cancelBtn.onclick = () => { state.editingAi = false; renderSettings(); };
  el.querySelectorAll('[data-ai-model]').forEach(inp => { inp.oninput = checkInlineWarns; });
  if (state.editingAi) checkInlineWarns();
  const aiForm = el.querySelector('#ai-routing-form');
  if (aiForm) aiForm.onsubmit = async e => {
    e.preventDefault();
    const orderIn = el.querySelector('#ai-order-in').value.split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
    const taskTiers = {
      coverLetter: el.querySelector('#ai-tier-coverLetter').value,
      cv: el.querySelector('#ai-tier-cv').value,
      prep: el.querySelector('#ai-tier-prep').value,
    };
    const nextModels = {};
    el.querySelectorAll('[data-ai-model]').forEach(inp => {
      const [pk, tk] = inp.getAttribute('data-ai-model').split(':');
      const v = inp.value.trim();
      if (v) { nextModels[pk] = nextModels[pk] || {}; nextModels[pk][tk] = v; }
    });
    const r = await post('/api/ai-config', { order: orderIn, taskTiers, models: nextModels });
    if (r.ok) { state.editingAi = false; load(); }
    else alert(r.error || 'Could not save AI routing.');
  };
}
function render() {
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === state.tab));
  ['applied','queue','insights','add','profile','settings'].forEach(t => document.getElementById('tab-' + t).classList.toggle('hide', state.tab !== t));
  renderApplied(); renderQueue(); renderInsights(); renderAdd(); renderProfile(); renderSettings();
}
document.addEventListener('click', async e => {
  if (e.target.id === 'modal-bg') { closeModal(); return; }
  const nb = e.target.closest('.nav-btn'); if (nb) { state.tab = nb.dataset.tab; render(); return; }
  const sf = e.target.closest('[data-sf]'); if (sf) { state.statusFilter = sf.dataset.sf; renderApplied(); return; }
  const tg = e.target.closest('[data-toggle]'); if (tg) { state.expanded[tg.dataset.toggle] = !state.expanded[tg.dataset.toggle]; renderApplied(); return; }
  const sr = e.target.closest('[data-savereason]'); if (sr) { const id = sr.dataset.savereason; const v = document.getElementById('rsn-' + id).value; const idtEl = document.getElementById('idt-' + id); const idt = idtEl ? idtEl.value : undefined; await post('/api/status', { id, outcomeReason: v, interviewAt: idt || null }); load(); return; }
  const ad = e.target.closest('[data-actiondone]'); if (ad) { await post('/api/status', { id: ad.dataset.actiondone, actionDone: true }); load(); return; }
  const bk = e.target.closest('[data-back]'); if (bk) { await post('/api/status', { id: bk.dataset.back, status: 'Ready to Apply' }); load(); return; }
  const dl = e.target.closest('[data-del]'); if (dl) { if (confirm('Remove this job from your local tracker?')) { await post('/api/delete', { id: dl.dataset.del }); load(); } return; }
  const mk = e.target.closest('[data-mark]'); if (mk) { await post('/api/status', { id: mk.dataset.mark, status: 'Awaiting Response' }); load(); return; }
  const tl = e.target.closest('[data-tailor]'); if (tl) { const job = state.jobs.find(j => j.id === tl.dataset.tailor); if (!job) return; tl.textContent = 'Drafting...'; const d = await post('/api/tailor', { id: job.id }); tl.textContent = 'Cover Letter & Email'; if (d.ok) openTailorModal(job, d, false); else alert(d.error || 'Could not draft'); return; }
  const fu = e.target.closest('[data-followup]'); if (fu) { const job = state.jobs.find(j => j.id === fu.dataset.followup); if (!job) return; const d = await post('/api/followup-draft', { id: job.id }); if (d.ok) openTailorModal(job, d, true); return; }
  const fl = e.target.closest('[data-fill]'); if (fl) { fl.textContent = 'Opening...'; const r = await post('/api/autofill', { id: fl.dataset.fill }); alert(r.ok ? (r.submitted ? 'Submitted!' : (r.blockedReason || 'Pre-filled in Chrome')) : (r.error || 'Error')); load(); return; }
});
document.addEventListener('change', async e => {
  if (e.target.dataset && e.target.dataset.st) {
    await post('/api/status', { id: e.target.dataset.st, status: e.target.value });
    load();
  }
});
load();
</script>
</body>
</html>`;
}

async function readJson(req) {
  let raw = "";
  for await (const c of req) raw += c;
  return raw ? JSON.parse(raw) : {};
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const send = (code, data) => {
    res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(data));
  };

  if (req.method === "GET" && url.pathname === "/favicon.ico") {
    res.writeHead(204);
    res.end();
    return;
  }
  if (req.method === "GET" && url.pathname === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(renderAppHtml());
    return;
  }
  if (req.method === "GET" && url.pathname === "/api/health") {
    return send(200, { ok: true });
  }
  if (req.method === "GET" && url.pathname === "/api/data") {
    const p = loadProfile();
    const aiPrefs = loadAiPreferences();
    const cvFound = Boolean(getMasterCvPath(p));
    const configuredAi = listConfiguredAiProviders(process.env, aiPrefs, "coverLetter");
    const aiProvider = configuredAi.length
      ? `${configuredAi.join(" → ")} → local fallback`
      : "local-deterministic ($0 offline)";
    return send(200, {
      jobs: loadTracker().map((j) => ({ ...j, hiringSource: classifyHiringSource(j) })),
      profile: p,
      sentLog: loadSentLog(),
      cvFound,
      config: {
        imapConfigured: Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD),
        smtpConfigured: Boolean((process.env.SMTP_USER || process.env.GMAIL_USER) && (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD)),
        imapHost: process.env.IMAP_HOST || "imap.gmail.com",
        imapPort: Number(process.env.IMAP_PORT || 993),
        syncSince: process.env.GMAIL_SYNC_SINCE || "Rolling 90 days",
        dailyLimit: Math.max(1, Number(process.env.AUTO_EMAIL_DAILY_LIMIT || 15)),
        hostLabel: HOST === "0.0.0.0" ? "0.0.0.0 (LAN mode)" : `${HOST} (local only)`,
        aiProvider,
        configuredAiCount: configuredAi.length,
        aiPrefs: {
          order: resolveProviderOrder(process.env, aiPrefs),
          taskTiers: { ...DEFAULT_TASK_TIERS, ...(aiPrefs.taskTiers || {}) },
          models: aiPrefs.models || {},
        },
        aiCatalog: PROVIDER_MODEL_CATALOG,
        aiDeprecatedModels: DEPRECATED_MODELS,
        aiCatalogVerified: CATALOG_VERIFIED_DATE,
        aiLiveModels: liveModelsCache,
        aiWarnings: getConfiguredModelWarnings(process.env, aiPrefs, liveModelsCache),
        calendar: getCalendarConfigStatus(process.env),
        calendarFeedUrl: `http://127.0.0.1:${PORT}/api/calendar-feed.ics?token=${encodeURIComponent(getOrCreateCalendarFeedToken(process.env))}`,
        cvFound,
      },
    });
  }
  if (req.method === "POST" && url.pathname === "/api/ai-models") {
    try {
      const resModels = await fetchAvailableModels(process.env);
      liveModelsCache = resModels;
      return send(200, resModels);
    } catch (err) {
      return send(500, { ok: false, error: err?.message || "Could not fetch models" });
    }
  }
  if (req.method === "POST" && url.pathname === "/api/test-ai") {
    try {
      return send(200, await testAiRouting(process.env, loadAiPreferences(), { liveModels: liveModelsCache }));
    } catch (err) {
      return send(500, { ok: false, error: err?.message || "AI routing test failed" });
    }
  }
  if (req.method === "POST" && url.pathname === "/api/ai-config") {
    try {
      const b = await readJson(req);
      const validSet = new Set(DEFAULT_PROVIDER_ORDER);
      const order = Array.isArray(b.order)
        ? [...new Set(b.order.map((x) => String(x || "").trim().toLowerCase()).filter((x) => validSet.has(x)))]
        : DEFAULT_PROVIDER_ORDER;
      const taskTiers = {};
      for (const tk of ["coverLetter", "cv", "prep"]) {
        const v = String(b.taskTiers?.[tk] || DEFAULT_TASK_TIERS[tk]).toLowerCase();
        taskTiers[tk] = v === "strong" ? "strong" : "fast";
      }
      const models = {};
      if (b.models && typeof b.models === "object") {
        for (const pk of DEFAULT_PROVIDER_ORDER) {
          if (!b.models[pk] || typeof b.models[pk] !== "object") continue;
          const entry = {};
          for (const tk of ["fast", "strong"]) {
            const mv = String(b.models[pk][tk] || "").trim().slice(0, 100);
            if (mv && /^[a-zA-Z0-9._:/-]+$/.test(mv)) entry[tk] = mv;
          }
          if (Object.keys(entry).length) models[pk] = entry;
        }
      }
      saveAiPreferences({ order, taskTiers, models });
      clearAiCooldowns();
      return send(200, { ok: true });
    } catch (err) {
      return send(400, { ok: false, error: err?.message || "Invalid AI config" });
    }
  }
  if (req.method === "POST" && url.pathname === "/api/test-imap") {
    try { return send(200, await syncEmailOutcomes({ dryRun: true })); }
    catch (err) { return send(500, { ok: false, error: err?.message || "IMAP connection failed" }); }
  }
  if (req.method === "POST" && url.pathname === "/api/tailor") {
    try {
      const b = await readJson(req);
      const job = loadTracker().find((j) => j.id === b.id);
      if (!job) return send(404, { ok: false, error: "Job not found" });
      const draft = await tailorForJob(job);
      return send(200, { ok: true, ...draft });
    } catch (err) {
      return send(500, { ok: false, error: err?.message || "Could not generate draft" });
    }
  }
  if (req.method === "OPTIONS" && url.pathname === "/api/add-job") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    });
    res.end();
    return;
  }
  if (req.method === "GET" && url.pathname === "/api/calendar-feed.ics") {
    const tok = url.searchParams.get("token") || "";
    if (!verifyCalendarFeedToken(tok, process.env)) {
      res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Invalid or missing calendar feed token.");
      return;
    }
    const jobs = getCalendarFeedJobs(loadTracker());
    res.writeHead(200, { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-store" });
    res.end(buildCalendarEventsIcs(jobs));
    return;
  }
  if (req.method === "POST" && url.pathname === "/api/test-calendar") {
    try { return send(200, await syncCalendar({ dryRun: true })); }
    catch (err) { return send(500, { ok: false, error: err?.message || "Calendar test failed" }); }
  }
  if (req.method === "POST" && url.pathname === "/api/sync-calendar") {
    try { return send(200, await syncCalendar({ dryRun: false })); }
    catch (err) { return send(500, { ok: false, error: err?.message || "Calendar sync failed" }); }
  }
  if (req.method === "GET" && url.pathname === "/api/calendar-all.ics") {
    const jobs = loadTracker().filter((j) => ["Interview", "Assessment", "Offer", "Awaiting Response"].includes(j.status) || (j.appliedAt && j.status === "Applied"));
    const ics = buildCalendarEventsIcs(jobs);
    res.writeHead(200, { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="local-jobagent-reminders.ics"' });
    res.end(ics);
    return;
  }
  if (req.method === "GET" && url.pathname.startsWith("/api/calendar/") && url.pathname.endsWith(".ics")) {
    const id = decodeURIComponent(url.pathname.slice("/api/calendar/".length, -4));
    const job = loadTracker().find((j) => j.id === id);
    if (!job) { res.writeHead(404); res.end("Job not found"); return; }
    const safeSlug = String(job.company || "job").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32) || "job";
    const ics = buildCalendarEventsIcs([job]);
    res.writeHead(200, { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="${safeSlug}-reminder.ics"` });
    res.end(ics);
    return;
  }
  if (req.method === "GET" && url.pathname.startsWith("/api/cv/")) {
    const safeFile = path.basename(decodeURIComponent(url.pathname.slice("/api/cv/".length)));
    const full = path.join(TAILORED_DIR, safeFile);
    if (!safeFile.endsWith(".pdf") || !fs.existsSync(full)) { res.writeHead(404); res.end("PDF not found"); return; }
    res.writeHead(200, { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${safeFile}"` });
    fs.createReadStream(full).pipe(res);
    return;
  }
  if (req.method === "POST" && url.pathname === "/api/tailor-pdf") {
    try {
      const b = await readJson(req);
      const jobs = loadTracker();
      const job = jobs.find((j) => j.id === b.id);
      if (!job) return send(404, { ok: false, error: "Job not found" });
      const resPdf = await generateTailoredCvPdf(job);
      job.tailoredPdfFile = resPdf.fileName;
      job.matchScore = resPdf.match.score;
      job.matchedKeywords = resPdf.match.matched;
      job.missingKeywords = resPdf.match.missing;
      saveTracker(jobs);
      return send(200, { ok: true, fileName: resPdf.fileName, match: resPdf.match, provider: resPdf.provider, aiAttempts: resPdf.aiAttempts, rejectedHallucinations: resPdf.rejectedHallucinations });
    } catch (err) {
      return send(500, { ok: false, error: err?.message || "PDF generation failed" });
    }
  }
  if (req.method === "POST" && url.pathname === "/api/prep") {
    try {
      const b = await readJson(req);
      const job = loadTracker().find((j) => j.id === b.id);
      if (!job) return send(404, { ok: false, error: "Job not found" });
      return send(200, { ok: true, ...(await generateInterviewPrep(job)) });
    } catch (err) {
      return send(500, { ok: false, error: err?.message || "Prep generation failed" });
    }
  }
  if (req.method === "POST" && url.pathname === "/api/followup-draft") {
    const b = await readJson(req);
    const job = loadTracker().find((j) => j.id === b.id);
    if (!job) return send(404, { ok: false, error: "Job not found" });
    return send(200, { ok: true, coverLetter: buildFollowUpDraft(job), provider: "follow-up-template", matched: [], missing: [], score: job.matchScore || 80 });
  }
  if (req.method === "POST" && url.pathname === "/api/email-apply") {
    try {
      const b = await readJson(req);
      return send(200, await sendEmailApplication({ jobId: b.jobId, to: b.to, subject: b.subject, body: b.body, attachCv: b.attachCv !== false, dryRun: Boolean(b.dryRun) }));
    } catch (err) {
      return send(400, { ok: false, error: err?.message || "Could not send email" });
    }
  }
  if (req.method === "POST" && url.pathname === "/api/delete") {
    const b = await readJson(req);
    saveTracker(loadTracker().filter((j) => j.id !== b.id));
    return send(200, { ok: true });
  }
  if (req.method === "POST" && url.pathname === "/api/add-job") {
    const b = await readJson(req);
    const rawUrl = String(b.applyUrl || "").trim();
    if (rawUrl && !/^https?:\/\//i.test(rawUrl)) {
      res.writeHead(400, { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" });
      res.end(JSON.stringify({ ok: false, error: "Only http:// or https:// job URLs are allowed." }));
      return;
    }
    const jobs = loadTracker();
    const rawEmail = String(b.contactEmail || "").trim();
    const description = String(b.description || "").trim().slice(0, 4000);
    const entry = {
      id: `job-${Date.now().toString(36)}`,
      company: String(b.company || "").trim(),
      title: String(b.title || "").trim(),
      location: String(b.location || "").trim(),
      portal: String(b.portal || "Manual").trim(),
      applyUrl: rawUrl,
      contactEmail: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) ? rawEmail : "",
      description,
      status: "Ready to Apply",
      createdAt: new Date().toISOString(),
      appliedAt: null,
    };
    const match = scoreJobMatch(entry, loadProfile());
    entry.matchScore = match.score;
    entry.matchedKeywords = match.matched;
    entry.missingKeywords = match.missing;
    jobs.unshift(entry);
    saveTracker(jobs);
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*" });
    res.end(JSON.stringify({ ok: true, job: entry }));
    return;
  }
  if (req.method === "POST" && url.pathname === "/api/status") {
    const b = await readJson(req);
    const jobs = loadTracker().map((j) => {
      if (j.id !== b.id) return j;
      const nextSt = b.status || j.status;
      const appliedAt = APPLIED_STATUSES.includes(nextSt) ? (j.appliedAt || new Date().toISOString()) : (nextSt === "Ready to Apply" ? null : j.appliedAt);
      return {
        ...j,
        status: nextSt,
        appliedAt,
        outcomeReason: b.outcomeReason !== undefined ? String(b.outcomeReason).trim() : j.outcomeReason,
        interviewAt: b.interviewAt !== undefined ? (b.interviewAt ? String(b.interviewAt).trim() : null) : j.interviewAt,
        actionNeeded: b.actionDone ? false : j.actionNeeded,
        actionDoneAt: b.actionDone ? new Date().toISOString() : j.actionDoneAt,
      };
    });
    saveTracker(jobs);
    return send(200, { ok: true });
  }
  if (req.method === "POST" && url.pathname === "/api/profile") {
    const b = await readJson(req);
    const cur = loadProfile();
    const parts = String(b.fullName || "").trim().split(/\s+/);
    cur.fullName = b.fullName || cur.fullName;
    cur.firstName = parts[0] || cur.firstName;
    cur.lastName = parts.slice(1).join(" ") || cur.lastName;
    cur.email = b.email ?? cur.email;
    cur.phone = b.phone ?? cur.phone;
    cur.city = b.city ?? cur.city;
    cur.postcode = b.postcode ?? cur.postcode;
    cur.country = b.country ?? cur.country;
    cur.links = {
      ...(cur.links || {}),
      linkedin: b.linkedin ?? cur.links?.linkedin,
      portfolio: b.portfolio ?? cur.links?.portfolio,
      github: b.github ?? cur.links?.github,
    };
    cur.cv = {
      ...(cur.cv || {}),
      masterFile: b.cvMasterFile ?? cur.cv?.masterFile,
      uploadFilename: b.cvUploadFilename ?? cur.cv?.uploadFilename,
    };
    cur.preferences = {
      ...(cur.preferences || {}),
      searchLocation: b.searchLocation ?? cur.preferences?.searchLocation,
      salaryExpectation: b.salaryExpectation ?? cur.preferences?.salaryExpectation,
      noticePeriod: b.noticePeriod ?? cur.preferences?.noticePeriod,
      certifications: b.certifications ?? cur.preferences?.certifications,
      availability: b.availability ?? cur.preferences?.availability,
      workAuthorizationNote: b.workAuthorizationNote ?? cur.preferences?.workAuthorizationNote,
      searchKeywords: String(b.searchKeywords || "").split(",").map((x) => x.trim()).filter(Boolean),
      excludeKeywords: String(b.excludeKeywords || "").split(",").map((x) => x.trim()).filter(Boolean),
      rssFeeds: String(b.rssFeeds || "").split(",").map((x) => x.trim()).filter((x) => /^https?:\/\//i.test(x)),
    };
    cur.answers = {
      ...(cur.answers || {}),
      summary: b.summary ?? cur.answers?.summary,
      motivation: b.motivation ?? cur.answers?.motivation,
      recentProjectOrAchievement: b.recentProjectOrAchievement ?? cur.answers?.recentProjectOrAchievement,
      stakeholderExample: b.stakeholderExample ?? cur.answers?.stakeholderExample,
    };
    saveProfile(cur);
    return send(200, { ok: true });
  }
  if (req.method === "POST" && url.pathname === "/api/discover") {
    try { return send(200, await discoverJobs()); }
    catch (err) { return send(500, { ok: false, error: err?.message || "Discovery failed" }); }
  }
  if (req.method === "POST" && url.pathname === "/api/sync-outcomes") {
    try { return send(200, await syncEmailOutcomes({ dryRun: false })); }
    catch (err) { return send(500, { ok: false, error: err?.message || "IMAP sync failed" }); }
  }
  if (req.method === "POST" && url.pathname === "/api/autofill") {
    try {
      const b = await readJson(req);
      const jobs = loadTracker();
      const job = jobs.find((j) => j.id === b.id);
      if (!job) return send(404, { ok: false, error: "Job not found" });
      const resFill = await autofillJobInBrowser(job, { attemptSubmit: true });
      if (resFill.submitted) {
        job.status = "Awaiting Response";
        job.appliedAt = new Date().toISOString();
        job.appliedVia = `Browser Auto-Apply (${job.portal || "Portal"})`;
        saveTracker(jobs);
        appendSentLog({ jobId: job.id, company: job.company, title: job.title, method: "portal", to: resFill.url, result: "accepted" });
      }
      return send(200, resFill);
    } catch (err) {
      return send(500, { ok: false, error: err?.message || "Playwright autofill failed" });
    }
  }
  res.writeHead(404);
  res.end("Not found");
});

server.listen(PORT, HOST, () => {
  const displayHost = HOST === "0.0.0.0" ? "localhost (and your LAN IP on trusted Wi-Fi)" : HOST;
  console.log(`Local JobAgent running at http://${displayHost}:${PORT}`);
  if (HOST === "0.0.0.0") {
    console.log("Warning: Dashboard has no login wall. Use only on trusted home Wi-Fi or Tailscale — never expose publicly.");
  }
});
