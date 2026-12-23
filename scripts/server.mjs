/**
 * Job Copilot Starter — https://github.com/sdhbyf2/job-copilot-starter
 * @author @sdhbyf2
 * @license MIT
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import {
  APPLIED_STATUSES,
  loadEnvLocal,
  loadProfile,
  saveProfile,
  loadTracker,
  saveTracker,
  loadSentLog,
  appendSentLog,
  getMasterCvPath,
} from "./copilot-helpers.mjs";
import { syncEmailOutcomes } from "./gmail-sync.mjs";
import { discoverJobs } from "./discover.mjs";
import { autofillJobInBrowser } from "./playwright-apply.mjs";
import { tailorForJob } from "./tailor.mjs";
import { sendEmailApplication } from "./email-apply.mjs";

loadEnvLocal();
const HOST = process.env.HOST || "127.0.0.1";
const PORT = Number(process.env.JOB_COPILOT_PORT || 4456);

function renderAppHtml() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Job Copilot — Personal Application Tracker</title>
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
  .box { background:#0c1210; border:1px solid var(--border); border-radius:8px; padding:10px 12px; font-size:12px; }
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
  <span class="brand">JOB COPILOT</span>
  <button class="nav-btn active" data-tab="applied">Applied Roles</button>
  <button class="nav-btn" data-tab="queue">Ready Queue</button>
  <button class="nav-btn" data-tab="add">Add Job</button>
  <button class="nav-btn" data-tab="profile">My Profile</button>
  <button class="nav-btn" data-tab="settings">Settings</button>
</nav>
<div class="container">
  <section id="tab-applied" class="panel"></section>
  <section id="tab-queue" class="panel hide"></section>
  <section id="tab-add" class="panel hide"></section>
  <section id="tab-profile" class="panel hide"></section>
  <section id="tab-settings" class="panel hide"></section>
</div>
<div id="modal-bg" class="modal-bg" role="dialog" aria-modal="true"><div id="modal-card" class="modal-card"></div></div>
<footer style="text-align:center;font-size:11.5px;color:var(--muted);padding:0 16px 24px;">
  Job Copilot Starter &middot; Built by <a class="link" href="https://github.com/sdhbyf2/job-copilot-starter" target="_blank" rel="noopener noreferrer">@sdhbyf2</a> &middot; MIT License
</footer>
<script>
const APPLIED = ['Awaiting Response','Interview','Assessment','Offer','Interview Lost','Not Selected','Email Bounced'];
let state = { jobs: [], profile: {}, config: {}, tab: 'applied', statusFilter: '', q: '', sort: 'newest', qSearch: '', qPortal: '', editingProfile: false, expanded: {} };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = j => APPLIED.includes(j.status) ? j.status : (j.status === 'Applied' ? 'Awaiting Response' : j.status);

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
  applied.forEach(j => { const s = norm(j); cnt[s] = (cnt[s] || 0) + 1; });
  const list = applied.filter(j => {
    const s = norm(j);
    if (state.statusFilter && s !== state.statusFilter) return false;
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
    const main = '<tr class="ar-row">' +
      '<td class="lead" style="width:32%"><strong>' + esc(j.company) + '</strong><span class="sep">&middot;</span>' +
        (j.applyUrl ? '<a class="link" href="' + esc(j.applyUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(j.title) + ' &#8599;</a>' : esc(j.title)) +
        '<div class="meta">' + esc(j.location || '-') + ' &middot; ' + esc(j.portal || 'Portal') + '</div></td>' +
      '<td data-label="Applied & Channel" style="width:20%"><strong>' + fmtDate(j.appliedAt || j.createdAt) + '</strong><div class="meta">' + esc(j.appliedVia || j.portal || 'Applied') + '</div></td>' +
      '<td data-label="Match" style="width:10%"><span class="badge">' + (j.matchScore || 80) + '%</span></td>' +
      '<td data-label="Status & Reason" style="width:24%"><select class="st-select" data-st="' + esc(j.id) + '">' +
        APPLIED.map(o => '<option value="' + esc(o) + '"' + (o === st ? ' selected' : '') + '>' + esc(o) + '</option>').join('') +
        '</select><div class="meta">' + esc(j.outcomeReason || (st === 'Awaiting Response' ? 'No email update yet' : '')) + '</div></td>' +
      '<td data-label="Actions" style="width:14%"><button class="btn" data-toggle="' + esc(j.id) + '">' + (exp ? 'Hide &#9652;' : 'More &#9662;') + '</button></td></tr>';
    if (!exp) return main;
    return main + '<tr class="drawer"><td colspan="5"><div class="drawer-grid">' +
      '<div class="box"><div class="box-t">Email Evidence</div>' + esc(j.outcomeEmailSubject || 'No matched email yet.') + '<div class="meta">' + esc(j.outcomeEmailSnippet || '') + '</div></div>' +
      '<div class="box"><div class="box-t">Notes / Reason</div><input style="width:100%" id="rsn-' + esc(j.id) + '" value="' + esc(j.outcomeReason || '') + '" placeholder="e.g. Interview lost on technical round"/> <button class="btn primary" style="margin-top:6px" data-savereason="' + esc(j.id) + '">Save Reason</button></div>' +
      '<div class="box"><div class="box-t">Actions</div><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn" data-back="' + esc(j.id) + '">Move back to Ready</button><button class="btn" data-del="' + esc(j.id) + '">Delete</button></div></div>' +
      '</div></td></tr>';
  }).join('');
  el.innerHTML =
    '<div class="row-between"><div><h2 class="title">Applied Roles &amp; Outcome Tracker</h2><p class="sub">All your applications in one responsive table. Works for any profession.</p></div>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" id="btn-sync">Sync Gmail Outcomes</button><button class="btn" id="btn-csv">Export CSV</button></div></div>' +
    '<div class="kpis">' +
      [['','Total Applied',applied.length],['Awaiting Response','Awaiting',cnt['Awaiting Response']],['Interview','Interview',cnt.Interview],['Assessment','Assessment',cnt.Assessment],['Interview Lost','Interview Lost',cnt['Interview Lost']],['Not Selected','Not Selected',cnt['Not Selected']+cnt['Email Bounced']]]
      .map(([k,l,v]) => '<button class="kpi' + (state.statusFilter===k?' active':'') + '" data-sf="' + esc(k) + '"><div class="kpi-l">' + esc(l) + '</div><div class="kpi-v">' + v + '</div></button>').join('') +
    '</div>' +
    '<div class="toolbar"><input class="search" id="ar-q" placeholder="Search company, role, reason..." value="' + esc(state.q) + '"/>' +
    '<select id="ar-sort"><option value="newest">Newest</option><option value="score">Highest Match</option><option value="company">Company A-Z</option></select></div>' +
    '<div class="pills">' + [''].concat(APPLIED).map(k => '<button class="pill' + (state.statusFilter===k?' active':'') + '" data-sf="' + esc(k) + '">' + (k||'All') + '</button>').join('') + '</div>' +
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
  el.innerHTML = '<div class="row-between"><div><h2 class="title">Ready Queue (' + allReady.length + ')</h2><p class="sub">Jobs discovered from your config/profile.json keywords or added manually.</p></div>' +
    '<button class="btn solid" id="btn-disc">Run Discovery</button></div>' +
    '<div class="toolbar">' +
      '<input class="search" id="q-search" placeholder="Search company, role, location, or portal..." value="' + esc(state.qSearch) + '"/>' +
      '<select id="q-portal"><option value="">All Portals</option>' + portals.map(p => '<option value="' + esc(p) + '"' + (p === state.qPortal ? ' selected' : '') + '>' + esc(p) + '</option>').join('') + '</select>' +
      '<span class="toolbar-meta">' + q.length + ' ready</span>' +
    '</div>' +
    '<div class="table-wrap"><table><thead><tr><th style="width:45%">Company &middot; Role</th><th style="width:25%">Location &middot; Portal</th><th style="width:30%">Actions</th></tr></thead><tbody>' +
    (q.map(j => '<tr class="ar-row"><td class="lead"><strong>' + esc(j.company) + '</strong><span class="sep">&middot;</span><a class="link" href="' + esc(j.applyUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(j.title) + ' &#8599;</a>' + (j.matchScore ? '<div class="meta">Match: ' + esc(j.matchScore) + '%</div>' : '') + '</td>' +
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
    alert(r.ok ? 'Added ' + r.addedCount + ' new role(s).' : (r.error || 'Discovery failed'));
    load();
  };
}
function renderAdd() {
  const el = document.getElementById('tab-add');
  el.innerHTML = '<h2 class="title">Add a Job Manually</h2><p class="sub">Track any job in any industry.</p>' +
    '<form id="add-form" class="form-grid">' +
      '<div class="field"><label>Company *</label><input name="company" required/></div>' +
      '<div class="field"><label>Role Title *</label><input name="title" required/></div>' +
      '<div class="field"><label>Location</label><input name="location" placeholder="City / Remote"/></div>' +
      '<div class="field"><label>Portal</label><input name="portal" placeholder="LinkedIn / Company Site / Indeed"/></div>' +
      '<div class="field" style="grid-column:1/-1"><label>Application URL</label><input name="applyUrl" type="url" placeholder="https://..."/></div>' +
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
      ['Salary / Notice', [pref.salaryExpectation, pref.noticePeriod].filter(Boolean).join(' · ') || 'Not set'],
      ['LinkedIn / Portfolio / GitHub', [links.linkedin, links.portfolio, links.github].filter(Boolean).join(' · ') || 'Not set', true],
      ['Master CV File', cv.masterFile || 'Not set'],
      ['Upload Filename', cv.uploadFilename || 'Not set'],
      ['Search Keywords', (pref.searchKeywords || []).join(', ') || 'Not set', true],
      ['Exclude Keywords', (pref.excludeKeywords || []).join(', ') || 'None', true],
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
      '<div class="field"><label>Salary Expectation</label><input name="salaryExpectation" value="' + esc(pref.salaryExpectation||'') + '"/></div>' +
      '<div class="field"><label>Notice Period</label><input name="noticePeriod" value="' + esc(pref.noticePeriod||'') + '"/></div>' +
      '<div class="field" style="grid-column:1/-1"><label>Search Keywords (comma-separated, any field/role)</label><input name="searchKeywords" value="' + esc((pref.searchKeywords||[]).join(', ')) + '"/></div>' +
      '<div class="field" style="grid-column:1/-1"><label>Exclude Keywords (comma-separated)</label><input name="excludeKeywords" value="' + esc((pref.excludeKeywords||[]).join(', ')) + '"/></div>' +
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
function closeModal() { document.getElementById('modal-bg').classList.remove('open'); }
function openTailorModal(job, draft) {
  const bg = document.getElementById('modal-bg');
  const card = document.getElementById('modal-card');
  const matched = (draft.matched || []).map(k => '<span class="chip ok">' + esc(k) + '</span>').join('');
  const missing = (draft.missing || []).map(k => '<span class="chip miss">' + esc(k) + '</span>').join('');
  card.innerHTML =
    '<div class="row-between"><div><h2 class="title" style="margin:0">' + esc(job.company) + ' &middot; ' + esc(job.title) + '</h2>' +
    '<p class="sub" style="margin:2px 0 0">Match score: <strong>' + esc(draft.score) + '%</strong> &middot; Generator: <code>' + esc(draft.provider) + '</code></p></div>' +
    '<button class="btn" id="m-close">Close</button></div>' +
    '<div style="margin-bottom:10px">' + (matched || '<span class="meta">Add keywords in My Profile to improve match scoring.</span>') + missing + '</div>' +
    '<div class="field"><label>Cover Letter / Email Draft (edit before sending)</label><textarea id="m-body" rows="10">' + esc(draft.coverLetter || '') + '</textarea></div>' +
    '<div class="form-grid" style="margin-top:10px">' +
      '<div class="field"><label>Recipient Email (optional direct apply)</label><input id="m-to" type="email" placeholder="hiring@company.com"/></div>' +
      '<div class="field"><label>Email Subject</label><input id="m-subj" value="Application: ' + esc(job.title) + '"/></div>' +
    '</div>' +
    '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' +
      '<button class="btn" id="m-copy">Copy Draft</button>' +
      '<button class="btn solid" id="m-send">Send via SMTP (attaches Master CV)</button>' +
    '</div>';
  bg.classList.add('open');
  card.querySelector('#m-close').onclick = closeModal;
  card.querySelector('#m-copy').onclick = () => { navigator.clipboard?.writeText(card.querySelector('#m-body').value); card.querySelector('#m-copy').textContent = 'Copied!'; };
  card.querySelector('#m-send').onclick = async () => {
    const to = card.querySelector('#m-to').value.trim();
    const subject = card.querySelector('#m-subj').value.trim();
    const body = card.querySelector('#m-body').value.trim();
    if (!to) { alert('Enter a recipient email address first.'); return; }
    if (!confirm('Send this application with your Master CV attached to ' + to + '?')) return;
    card.querySelector('#m-send').textContent = 'Sending...';
    const r = await post('/api/email-apply', { jobId: job.id, to, subject, body });
    if (r.ok) { alert('Sent to ' + to + '!'); closeModal(); load(); }
    else { alert(r.error || 'Could not send email.'); card.querySelector('#m-send').textContent = 'Send via SMTP (attaches Master CV)'; }
  };
}
function renderSettings() {
  const el = document.getElementById('tab-settings');
  const c = state.config || {};
  const rows = [
    ['Gmail / IMAP Status', c.imapConfigured ? 'Configured (' + c.imapHost + ':' + c.imapPort + ')' : 'Not set — add GMAIL_USER & GMAIL_APP_PASSWORD in .env.local'],
    ['SMTP Email Apply', c.smtpConfigured ? 'Configured (daily cap: ' + c.dailyLimit + ')' : 'Not set — add GMAIL_APP_PASSWORD or SMTP_* in .env.local'],
    ['Master CV File', c.cvFound ? 'Found in cv/ folder' : 'Missing — add your PDF in cv/ and set path in My Profile'],
    ['Cover Letter Generator', c.aiProvider || 'local-deterministic ($0 offline)'],
    ['Server Binding', c.hostLabel || '127.0.0.1 (local only)'],
    ['Sync Lookback', c.syncSince || 'Rolling 90 days'],
  ];
  el.innerHTML =
    '<div class="row-between"><div><h2 class="title">Settings &amp; Connection Status</h2><p class="sub">Read-only status from <code>.env.local</code>. Raw passwords and API keys are never shown in the browser.</p></div>' +
    '<button class="btn primary" id="btn-test-imap">Test Gmail IMAP</button></div>' +
    '<div class="kv-grid">' + rows.map(([k, v]) =>
      '<div class="kv"><div class="kv-k">' + esc(k) + '</div><div class="kv-v" style="color:' + (/^Configured|^Found/.test(v) ? '#4ade80' : (/^Not set|^Missing/.test(v) ? 'var(--muted)' : 'var(--text)')) + '">' + esc(v) + '</div></div>'
    ).join('') + '</div>' +
    '<div id="imap-test-out" class="meta"></div>';
  el.querySelector('#btn-test-imap').onclick = async e => {
    e.target.textContent = 'Testing...';
    const out = el.querySelector('#imap-test-out');
    const r = await post('/api/test-imap', {});
    e.target.textContent = 'Test Gmail IMAP';
    out.textContent = r.ok ? 'Connected! Scanned ' + (r.totalScanned || 0) + ' emails (dry run — no files changed).' : ('Connection failed: ' + (r.error || 'Check .env.local'));
    out.style.color = r.ok ? '#4ade80' : '#f87171';
  };
}
function render() {
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === state.tab));
  ['applied','queue','add','profile','settings'].forEach(t => document.getElementById('tab-' + t).classList.toggle('hide', state.tab !== t));
  renderApplied(); renderQueue(); renderAdd(); renderProfile(); renderSettings();
}
document.addEventListener('click', async e => {
  if (e.target.id === 'modal-bg') { closeModal(); return; }
  const nb = e.target.closest('.nav-btn'); if (nb) { state.tab = nb.dataset.tab; render(); return; }
  const sf = e.target.closest('[data-sf]'); if (sf) { state.statusFilter = sf.dataset.sf; renderApplied(); return; }
  const tg = e.target.closest('[data-toggle]'); if (tg) { state.expanded[tg.dataset.toggle] = !state.expanded[tg.dataset.toggle]; renderApplied(); return; }
  const sr = e.target.closest('[data-savereason]'); if (sr) { const v = document.getElementById('rsn-' + sr.dataset.savereason).value; await post('/api/status', { id: sr.dataset.savereason, outcomeReason: v }); load(); return; }
  const bk = e.target.closest('[data-back]'); if (bk) { await post('/api/status', { id: bk.dataset.back, status: 'Ready to Apply' }); load(); return; }
  const dl = e.target.closest('[data-del]'); if (dl) { if (confirm('Remove this job from your local tracker?')) { await post('/api/delete', { id: dl.dataset.del }); load(); } return; }
  const mk = e.target.closest('[data-mark]'); if (mk) { await post('/api/status', { id: mk.dataset.mark, status: 'Awaiting Response' }); load(); return; }
  const tl = e.target.closest('[data-tailor]'); if (tl) { const job = state.jobs.find(j => j.id === tl.dataset.tailor); if (!job) return; tl.textContent = 'Drafting...'; const d = await post('/api/tailor', { id: job.id }); tl.textContent = 'Cover Letter & Email'; if (d.ok) openTailorModal(job, d); else alert(d.error || 'Could not draft'); return; }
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
    const cvFound = Boolean(getMasterCvPath(p));
    const aiProvider = process.env.OLLAMA_URL
      ? `Ollama (${process.env.OLLAMA_MODEL || "llama3.2"}) + local fallback`
      : process.env.GROQ_API_KEY
        ? "Groq free tier + local fallback"
        : process.env.GEMINI_API_KEY
          ? "Gemini free tier + local fallback"
          : "local-deterministic ($0 offline)";
    return send(200, {
      jobs: loadTracker(),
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
        cvFound,
      },
    });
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
  if (req.method === "POST" && url.pathname === "/api/email-apply") {
    try {
      const b = await readJson(req);
      return send(200, await sendEmailApplication({ jobId: b.jobId, to: b.to, subject: b.subject, body: b.body, dryRun: Boolean(b.dryRun) }));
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
    const jobs = loadTracker();
    const entry = {
      id: `job-${Date.now().toString(36)}`,
      company: String(b.company || "").trim(),
      title: String(b.title || "").trim(),
      location: String(b.location || "").trim(),
      portal: String(b.portal || "Manual").trim(),
      applyUrl: String(b.applyUrl || "").trim(),
      status: "Ready to Apply",
      matchScore: 80,
      createdAt: new Date().toISOString(),
      appliedAt: null,
    };
    jobs.unshift(entry);
    saveTracker(jobs);
    return send(200, { ok: true, job: entry });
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
      searchKeywords: String(b.searchKeywords || "").split(",").map((x) => x.trim()).filter(Boolean),
      excludeKeywords: String(b.excludeKeywords || "").split(",").map((x) => x.trim()).filter(Boolean),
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
  console.log(`Job Copilot Starter running at http://${displayHost}:${PORT}`);
  if (HOST === "0.0.0.0") {
    console.log("Warning: Dashboard has no login wall. Use only on trusted home Wi-Fi or Tailscale — never expose publicly.");
  }
});
