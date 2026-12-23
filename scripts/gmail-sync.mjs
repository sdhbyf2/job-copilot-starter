/**
 * Local JobAgent — https://github.com/sdhbyf2/local-jobagent
 * @author @sdhbyf2
 * @license MIT
 */
import fs from "node:fs";
import path from "node:path";
import tls from "node:tls";
import { fileURLToPath } from "node:url";
import {
  APPLIED_STATUSES,
  STORAGE_DIR,
  loadEnvLocal,
  loadSentLog,
  loadTracker,
  saveTracker,
  normalizeCompany,
} from "./copilot-helpers.mjs";

const __filename = fileURLToPath(import.meta.url);
const OUTCOME_REPORT_FILE = path.join(STORAGE_DIR, "email_outcomes_report.json");

function decodeMimeWords(str = "") {
  return String(str).replace(/=\?([^?]+)\?([BQ])\?([^?]+)\?=/gi, (_, _cs, enc, data) => {
    try {
      if (enc.toUpperCase() === "B") return Buffer.from(data, "base64").toString("utf8");
      const qp = data.replace(/_/g, " ").replace(/=([0-9A-F]{2})/gi, (__, h) => String.fromCharCode(parseInt(h, 16)));
      return Buffer.from(qp, "latin1").toString("utf8");
    } catch {
      return data;
    }
  });
}

function decodeQuotedPrintable(str = "") {
  return String(str)
    .replace(/=\r?\n/g, "")
    .replace(/=\s+/g, "")
    .replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
}

function stripHtmlLocal(html = "") {
  return String(html)
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function extractBodyText(raw = "") {
  const s = String(raw || "");
  // Split only on real MIME boundaries followed by headers, not "----" text dividers
  const parts = s.split(/(?:^|\r?\n)--[A-Za-z0-9'()+_,\-./:=?]{6,}(?:--)?\r?\n(?=(?:Content-|MIME-))/i);
  let chosen = s;
  let isBase64 = false;
  let isQp = false;
  let isHtml = false;
  if (parts.length > 1) {
    const plain = parts.find((p) => /Content-Type:\s*text\/plain/i.test(p));
    const html = parts.find((p) => /Content-Type:\s*text\/html/i.test(p));
    const pick = plain || html;
    if (pick) {
      const sep = pick.indexOf("\r\n\r\n");
      const head = sep >= 0 ? pick.slice(0, sep) : "";
      chosen = sep >= 0 ? pick.slice(sep + 4) : pick;
      isBase64 = /Content-Transfer-Encoding:\s*base64/i.test(head);
      isQp = /Content-Transfer-Encoding:\s*quoted-printable/i.test(head);
      isHtml = /Content-Type:\s*text\/html/i.test(head);
    }
  } else {
    isQp = /=3D|=\r?\n|=20/i.test(s);
    isHtml = /<(?:html|body|div|p|table|br)\b/i.test(s);
  }
  try {
    if (isBase64) {
      const cleanB64 = chosen.replace(/[^A-Za-z0-9+/=]/g, "");
      if (cleanB64.length >= 16) chosen = Buffer.from(cleanB64, "base64").toString("utf8");
    } else if (isQp || /=3D|=\r?\n/i.test(chosen)) {
      chosen = decodeQuotedPrintable(chosen);
    }
  } catch {}
  if (isHtml || /<(?:html|body|div|p|table|br)\b/i.test(chosen)) chosen = stripHtmlLocal(chosen);
  return chosen.replace(/=\r?\n/g, "").replace(/\uFFFD/g, "'").replace(/\s+/g, " ").trim().slice(0, 3200);
}

function parseHeaders(raw = "") {
  const unfolded = String(raw || "").replace(/\r?\n[ \t]+/g, " ");
  const out = {};
  for (const line of unfolded.split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx <= 0) continue;
    const k = line.slice(0, idx).trim().toLowerCase();
    const v = line.slice(idx + 1).trim();
    if (!out[k]) out[k] = decodeMimeWords(v);
  }
  return out;
}

class SimpleImapClient {
  constructor(host, port) {
    this.host = host;
    this.port = port;
    this.socket = null;
    this.tagNum = 0;
    this.buf = Buffer.alloc(0);
    this.pending = null;
    this.greetingResolve = null;
  }
  connect() {
    return new Promise((resolve, reject) => {
      this.socket = tls.connect(this.port, this.host, { servername: this.host });
      this.socket.setTimeout(45000);
      this.greetingResolve = resolve;
      this.socket.on("timeout", () => reject(new Error("IMAP timeout")));
      this.socket.on("error", (err) => {
        if (this.pending) {
          const p = this.pending;
          this.pending = null;
          p.reject(err);
        } else reject(err);
      });
      this.socket.on("data", (chunk) => this._onData(chunk));
    });
  }
  _onData(chunk) {
    this.buf = Buffer.concat([this.buf, chunk]);
    if (this.greetingResolve) {
      const idx = this.buf.indexOf("\r\n");
      if (idx !== -1) {
        const line = this.buf.slice(0, idx).toString("utf8");
        this.buf = this.buf.slice(idx + 2);
        const r = this.greetingResolve;
        this.greetingResolve = null;
        r(line);
      }
      return;
    }
    if (!this.pending) return;
    const text = this.buf.toString("latin1");
    const re = new RegExp(`(?:^|\\r\\n)${this.pending.tag} (OK|NO|BAD)[^\\r\\n]*\\r\\n`, "m");
    const m = text.match(re);
    if (m) {
      const p = this.pending;
      const out = this.buf.toString("utf8");
      this.pending = null;
      this.buf = Buffer.alloc(0);
      if (m[1] === "OK") p.resolve(out);
      else p.reject(new Error(`IMAP ${p.tag} ${m[1]}: ${m[0].trim()}`));
    }
  }
  cmd(command, { timeoutMs = 45000 } = {}) {
    return new Promise((resolve, reject) => {
      this.tagNum += 1;
      const tag = `A${String(this.tagNum).padStart(4, "0")}`;
      const timer = setTimeout(() => {
        if (this.pending?.tag === tag) {
          this.pending = null;
          reject(new Error(`IMAP command timeout: ${command.split(" ")[0]}`));
        }
      }, timeoutMs);
      this.buf = Buffer.alloc(0);
      this.pending = {
        tag,
        resolve: (val) => { clearTimeout(timer); resolve(val); },
        reject: (err) => { clearTimeout(timer); reject(err); },
      };
      this.socket.write(`${tag} ${command}\r\n`);
    });
  }
  close() {
    try { this.socket?.write("A9999 LOGOUT\r\n"); } catch {}
    try { this.socket?.end(); } catch {}
  }
}

function parseImapBlocks(raw = "") {
  const results = [];
  let pos = 0;
  while (true) {
    const start = raw.indexOf("* ", pos);
    if (start === -1) break;
    const fetchLineEnd = raw.indexOf("\r\n", start);
    if (fetchLineEnd === -1) break;
    const line = raw.slice(start, fetchLineEnd);
    const fm = line.match(/^\* \d+ FETCH \((.*)\{(\d+)\}$/);
    const uidM = line.match(/UID (\d+)/);
    if (!fm) { pos = fetchLineEnd + 2; continue; }
    const litStart = fetchLineEnd + 2;
    let nextStar = raw.indexOf("\r\n* ", litStart);
    let nextTag = raw.indexOf("\r\nA", litStart);
    let end = raw.length;
    if (nextStar !== -1 && nextStar < end) end = nextStar;
    if (nextTag !== -1 && nextTag < end) end = nextTag;
    const payload = raw.slice(litStart, end).replace(/\)\s*$/, "");
    results.push({ uid: uidM ? Number(uidM[1]) : 0, payload });
    pos = end + 2;
  }
  return results;
}

const GENERIC_DOMAINS = new Set([
  "gmail.com", "googlemail.com", "outlook.com", "hotmail.com", "yahoo.com", "icloud.com",
  "linkedin.com", "indeed.com", "reed.co.uk", "totaljobs.com", "cv-library.co.uk",
  "cwjobs.co.uk", "caterer.com", "monster.co.uk", "gumtree.com", "jooble.org",
  "jobs.nhs.uk", "trac.jobs", "adzuna.co.uk", "adzuna.com",
  "glassdoor.com", "ziprecruiter.com", "wellfound.com",
  "greenhouse.io", "ashbyhq.com", "lever.co", "workable.com", "workablemail.com",
  "myworkday.com", "smartrecruiters.com", "bamboohr.com", "teamtailor.com",
  "pinpointhq.com", "dover.com", "greenhouse-mail.io", "icims.com", "jobvite.com",
  "recruitee.com", "breezy.hr", "comeet-notifications.com", "ceipalmail.com",
  "broadbean.net", "rippling.com", "jazzhr.com", "successfactors.com", "taleo.net",
]);

function extractDomain(addr = "") {
  const m = String(addr).match(/@([a-z0-9.-]+\.[a-z]{2,})/i);
  if (!m) return "";
  const full = m[1].toLowerCase();
  const parts = full.split(".");
  if (parts.length >= 3 && ["co", "org", "ac", "gov"].includes(parts[parts.length - 2])) return parts.slice(-3).join(".");
  return parts.slice(-2).join(".");
}

function escapeRe(s = "") {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasWholePhrase(text = "", phrase = "") {
  const clean = String(phrase || "").trim();
  if (clean.length < 3) return false;
  return new RegExp(`(?<![a-z0-9])${escapeRe(clean)}(?![a-z0-9])`, "i").test(text);
}

function parseLinkedInAppSubject(subject = "") {
  const s = String(subject || "").replace(/\s+/g, " ").trim();
  const m = s.match(/^(?:re:\s*)?(?:your\s+)?application\s+to\s+(.+?)\s+at\s+(.+?)$/i);
  if (!m) return null;
  return { title: m[1].trim(), company: m[2].trim() };
}

function titleTokens(title = "") {
  const stop = new Set([
    "and", "the", "for", "with", "from", "that", "this", "into", "over", "per",
    "days", "day", "week", "uk", "us", "remote", "hybrid", "onsite", "equity",
    "visa", "sponsorship", "relocation", "start", "startup", "series", "base",
    "bonus", "salary", "new", "urgent", "contract", "perm", "permanent",
  ]);
  return String(title || "")
    .toLowerCase()
    .replace(/full[\s-]+stack/g, "fullstack")
    .replace(/front[\s-]+end/g, "frontend")
    .replace(/back[\s-]+end/g, "backend")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stop.has(w) && !/^\d+k?$/.test(w));
}

function isStrongLinkedInTitleMatch(emailTitle = "", jobTitle = "") {
  const eRaw = String(emailTitle || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const jRaw = String(jobTitle || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (!eRaw || !jRaw) return false;
  if (eRaw === jRaw) return true;
  if (eRaw.length >= 10 && (jRaw.includes(eRaw) || eRaw.includes(jRaw))) {
    const eSenior = /\b(?:senior|sr|staff|principal|lead)\b/.test(eRaw);
    const jSenior = /\b(?:senior|sr|staff|principal|lead)\b/.test(jRaw);
    const eMid = /\b(?:mid|junior|jr)\b/.test(eRaw);
    const jMid = /\b(?:mid|junior|jr)\b/.test(jRaw);
    if ((eMid && jSenior) || (eSenior && jMid)) return false;
    if (eRaw === jRaw.slice(0, eRaw.length)) return true;
  }
  const eTok = titleTokens(emailTitle);
  const jTok = titleTokens(jobTitle);
  if (!eTok.length || !jTok.length) return false;
  const eSet = new Set(eTok);
  const jSet = new Set(jTok);
  const genericRole = new Set([
    "manager", "specialist", "engineer", "developer", "analyst", "associate", "senior", "staff", "lead", "mid", "junior", "principal",
    "driver", "operative", "assistant", "worker", "technician", "cleaner", "chef", "cook", "barista", "nurse", "carer", "cashier",
    "porter", "attendant", "picker", "packer", "crew", "member", "helper", "labourer", "laborer", "plumber", "electrician", "mechanic",
  ]);
  const eSpec = [...eSet].filter((t) => !genericRole.has(t));
  const jSpec = [...jSet].filter((t) => !genericRole.has(t));
  if (eSpec.length > 0 && jSpec.length > 0 && !eSpec.some((t) => jSet.has(t))) return false;
  const common = [...eSet].filter((t) => jSet.has(t));
  return common.length / Math.min(eSet.size, jSet.size) >= 0.75 && common.length >= Math.min(2, eSet.size);
}

export function detectActionNeeded(subject = "", body = "", from = "") {
  const subj = String(subject || "");
  const txt = `${subj}\n${String(body || "")}`;
  const fromLower = String(from || "").toLowerCase();
  if (/(?:no[-\s]?reply|groups-noreply).*linkedin\.com/i.test(fromLower)) return null;
  if (/\b(?:no\s+action\s+(?:is\s+)?(?:required|needed)|no\s+need\s+to\s+reply|please\s+do\s+not\s+reply\s+to\s+this|automated\s+confirmation)\b/i.test(txt)) return null;
  if (/\b(?:well\s+done,\s+you\s+have\s+completed|thanks?\s+for\s+completing|thank\s+you\s+for\s+completing|you\s+have\s+completed\s+(?:the|your)|successfully\s+completed)\b/i.test(txt) && !/\b(?:please\s+complete|step\s*2|next\s+(?:is\s+a\s+)?(?:step|short)|invited\s+to)\b/i.test(txt)) return null;
  if (/\b(?:unfortunately|regret\s+to\s+inform|not\s+selected|not\s+moving\s+forward|not\s+progressing|won't\s+be\s+proceeding|position\s+has\s+been\s+filled|on\s+hold|delivery\s+status\s+notification)\b/i.test(txt)) return null;

  const pickLine = (re) => txt.split(/(?<=[.!?])\s+|\r?\n/).map((s) => s.replace(/\s+/g, " ").trim()).find((s) => re.test(s) && s.length > 8 && s.length < 240) || subj.slice(0, 140);
  const deadlineMatch = txt.match(/\b(?:by|before|deadline(?:\s+is)?|complete\s+by|expires?\s+on|due\s+by)\s+([A-Z][a-z]{2,8}\s+\d{1,2}(?:st|nd|rd|th)?(?:,?\s+\d{4})?|\d{1,2}\s+[A-Z][a-z]{2,8}(?:\s+\d{4})?|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|Friday|Monday|Tuesday|Wednesday|Thursday|Saturday|Sunday|tomorrow|end\s+of\s+week)\b/i);
  const deadline = deadlineMatch ? deadlineMatch[1].trim() : "";

  if (/\b(?:firstmind|hackerrank|codility|codesignal|testgorilla|pymetrics|shl|karat|take[-\s]?home|coding\s+challenge|cognitive\s+assessment|online\s+assessment|skills\s+assessment|complete\s+(?:your|the|this)\s+(?:assessment|test|challenge|questionnaire|task)|invited\s+to\s+(?:a|an|step\s*\d+)\s+(?:short\s+)?(?:cognitive\s+)?assessment)\b/i.test(txt)) {
    return {
      actionNeeded: true,
      actionType: "assessment",
      actionSummary: pickLine(/assessment|firstmind|hackerrank|codility|codesignal|testgorilla|pymetrics|shl|take[-\s]?home|challenge|test|questionnaire|task/i),
      deadline,
    };
  }
  if (/\b(?:calendly\.com|cal\.com|goodtime\.io|book\s+a\s+(?:slot|time|call)|schedule\s+(?:a|your|an)\s+(?:call|interview|chat|screen)|pick\s+a\s+time|share\s+your\s+availability|send\s+(?:us\s+)?your\s+availability|when\s+(?:are|would)\s+you\s+(?:be\s+)?(?:free|available)|select\s+a\s+time\s+slot)\b/i.test(txt)) {
    return {
      actionNeeded: true,
      actionType: "schedule",
      actionSummary: pickLine(/calendly|cal\.com|book\s+a|schedule|pick\s+a\s+time|availability|time\s+slot|free|available/i),
      deadline,
    };
  }
  if (/\b(?:please\s+(?:reply|respond|confirm|let\s+us\s+know|send\s+(?:over|us)|complete|provide|share)|could\s+you\s+(?:please\s+)?(?:confirm|share|send|reply|let\s+us\s+know|answer)|can\s+you\s+confirm|awaiting\s+your\s+(?:reply|response)|answer\s+a\s+few\s+questions|confirm\s+your\s+(?:right\s+to\s+work|salary|notice\s+period|interest|availability)|before\s+we\s+can\s+(?:proceed|progress|submit))\b/i.test(txt) && !/\b(?:reasonable\s+adjustments|accommodations?\s+during\s+the\s+process)\b/i.test(txt)) {
    return {
      actionNeeded: true,
      actionType: "reply",
      actionSummary: pickLine(/please\s+(?:reply|respond|confirm|let\s+us\s+know|send|complete|provide|share)|could\s+you|can\s+you\s+confirm|awaiting\s+your|answer\s+a\s+few|before\s+we\s+can/i),
      deadline,
    };
  }
  return null;
}

export function classifyEmailOutcome(subject = "", body = "", from = "", rawPayload = "") {
  const text = `${subject}\n${body}`;
  const subj = String(subject || "");
  const fromLower = String(from || "").toLowerCase();
  const raw = String(rawPayload || "");
  if (/groups-noreply@linkedin\.com|jobalerts-noreply@linkedin\.com|messages-noreply@linkedin\.com/i.test(fromLower)) {
    return { kind: "ignore", reason: "LinkedIn newsletter" };
  }
  if (/job alert|jobs you might|recommended jobs|new jobs matching|newsletter|receipt for|invoice from|security alert|verification code|one-time password|sign-in attempt|password reset/i.test(subj)) {
    return { kind: "ignore", reason: "" };
  }
  if (/mailer-daemon|postmaster|delivery status notification|undeliverable|address not found/i.test(`${from} ${subj}`)) {
    return { kind: "Bounce", reason: `Email bounced / undeliverable (${subj.slice(0, 120)})` };
  }
  // LinkedIn hides application rejection outcomes inside tracking URL tokens in HTML
  if (fromLower.includes("linkedin.com")) {
    if (/email_jobs_application_rejected(?:_\d+)?/i.test(raw) || /email_jobs_application_rejected(?:_\d+)?/i.test(body)) {
      const li = parseLinkedInAppSubject(subj);
      return {
        kind: "Not Selected",
        reason: li
          ? `LinkedIn update: application for "${li.title}" was not selected`
          : "LinkedIn update: application was not selected to move forward",
      };
    }
    if (/email_jobs_application_viewed(?:_\d+)?/i.test(raw)) {
      return { kind: "Confirmation", reason: "Application viewed on LinkedIn — awaiting recruiter response" };
    }
  }
  const pickSentence = (re) => {
    for (const s of String(body || "").split(/(?<=[.!?])\s+|\s*\|\s*/)) {
      const clean = s.replace(/\s+/g, " ").trim();
      if (re.test(clean) && clean.length >= 18 && clean.length <= 240) return clean;
    }
    return "";
  };
  if (/\b(?:pleased to offer|formal offer|job offer|offer of employment|offer letter|excited to extend an offer)\b/i.test(text) && !/\bunfortunately\b/i.test(text)) {
    return { kind: "Offer", reason: pickSentence(/offer/i) || subj.slice(0, 140) };
  }
  if (
    /\b(?:thank(?:s| you) for applying|application (?:has been |was )?(?:received|submitted)|we have received your application|application confirmation|we've received your application|successfully applied)\b/i.test(text) &&
    !/\bregret to inform|not be moving forward|will not be progressing|won't be proceeding|wont be proceeding|not be advancing|will not be advancing|decided not to proceed|decided not to move forward|decided not to take your application|decided to move forward with other|resume was not selected|not selected for the next stage|not an ideal fit|isn't an ideal fit|not shortlisted|unable to shortlist|position has been filled|role has been filled|pursuing other candidates|other candidates who are a closer match|unsuccessful|not interested|unable to sponsor|not able to sponsor|unfortunately\b/i.test(text)
  ) {
    return { kind: "Confirmation", reason: "Application received — awaiting recruiter response" };
  }
  const isClosed =
    /\b(?:closed this position|closed the role|cancelled the role|canceled the role|requisition has been closed|role (?:is|has been) (?:placed )?on hold|position (?:is|has been) (?:placed )?on hold|position has been filled|role has been filled|we have filled|no longer hiring for this|decided not to fill)\b/i.test(text);
  if (isClosed && !/\bunable to (?:personally )?(?:speak|reply|respond|reach out) (?:with|to) every\b/i.test(text)) {
    const reason = pickSentence(/closed|cancelled|canceled|on hold|filled|no longer hiring/i) || subj.slice(0, 140);
    return { kind: "Closed / On Hold", reason: reason.slice(0, 220) };
  }
  const isRej =
    /\bunfortunately\b|\bregret to inform\b|\bnot be moving forward\b|\bwill not be progressing\b|\bnot progressing\b|\bwon't be proceeding\b|\bwont be proceeding\b|\bnot be advancing\b|\bwill not be advancing\b|\bno longer considering\b|\bwill not be selecting\b|\bdecided not to proceed\b|\bdecided not to move forward\b|\bdecided not to take your application\b|\bdecided to move forward with other\b|\bdecided to pursue other\b|\bdecided not to hire\b|\bpassed on your application\b|\bnot a strong match\b|\bnot the right fit\b|\bwon't be able to offer\b|\bunsuccessful\b|\bnot selected\b|\bresume was not selected\b|\bnot selected for the next stage\b|\bnot an ideal fit\b|\bisn't an ideal fit\b|\bother candidates\b|\bmore closely match\b|\bcloser match\b|\bpursuing other candidates\b|\bwon't be moving forward\b|\bwont be moving forward\b|\bno longer moving forward\b|\bunable to offer you\b|\bnot taking your application further\b|\bwe are unable to progress\b|\bcannot proceed\b|\bnot a match at this time\b|\bunable to provide sponsorship\b|\bnot able to sponsor\b|\bnot shortlisted\b|\bunable to shortlist\b|\bleider\b|\babsage\b|\bmalheureusement\b|\bne pouvons pas donner suite\b|\blamentablemente\b|\bno continuaremos\b|\bhelaas\b|\binfelizmente\b/i.test(text);
  if (isRej && !/\bunable to (?:personally )?(?:speak|reply|respond|reach out) (?:with|to) every\b|\bif you (?:have|do) not hear(?:d)? back\b/i.test(text)) {
    const postInterview =
      /\bafter (?:our |your |the )?(?:interview|call|chat|conversation|speaking with|meeting)\b|\bfollowing (?:our |your |the )?(?:interview|call|chat|conversation|technical|final)\b|\bthank(?:s| you) for (?:taking the time to )?(?:speaking|meeting|interviewing|chatting)\b|\binterview feedback\b/i.test(text);
    const reason = pickSentence(/unfortunately|regret|not moving forward|not progressing|won't be proceeding|wont be proceeding|not advancing|no longer considering|not selected|not an ideal fit|isn't an ideal fit|not the right fit|not a strong match|on hold|closed|cancelled|other candidates|sponsorship|more closely|filled|feedback|unsuccessful|shortlist|unable to|leider|absage|malheureusement|lamentablemente|helaas|infelizmente/i) || subj.slice(0, 140);
    return { kind: postInterview ? "Interview Lost" : "Not Selected", reason: reason.slice(0, 220) };
  }
  if (/\b(?:interview invitation|invite you to (?:an |a )?(?:interview|call|chat)|schedule (?:your |an |a )?(?:interview|call|chat|meeting)|interview (?:is |has been )?(?:scheduled|confirmed)|screening call|intro(?:ductory)? call|technical interview|hiring manager (?:call|interview)|calendly\.com|google meet|zoom\.us\/j\/|teams\.microsoft\.com|like to arrange a call)\b/i.test(text) && !/\bthank(?:s| you) for applying\b/i.test(subj)) {
    return { kind: "Interview", reason: pickSentence(/interview|schedule|call|meeting|invite|calendly|zoom|teams/i) || subj.slice(0, 140) };
  }
  if (/\b(?:hackerrank|codility|codesignal|take[-\s]?home|technical assessment|cognitive assessment|coding challenge|online assessment|skills assessment|complete an assessment|ai interview)\b/i.test(text) && !/\bthank(?:s| you) for applying\b/i.test(subj)) {
    return { kind: "Assessment", reason: pickSentence(/assessment|challenge|take[-\s]?home|test|interview/i) || subj.slice(0, 140) };
  }
  return { kind: "ignore", reason: "" };
}

function matchEmailToJobs(msg, allJobs, sentByJobId, isBounce = false) {
  const fromLower = msg.from.toLowerCase();
  const fromDomain = extractDomain(fromLower);
  const subjLower = msg.subject.toLowerCase();
  const bodyLower = msg.body.toLowerCase();
  const hay = `${fromLower} ${subjLower} ${bodyLower}`;
  const li = fromLower.includes("linkedin.com") ? parseLinkedInAppSubject(msg.subject) : null;
  let best = null;
  let bestScore = 0;

  for (const job of allJobs) {
    const sent = sentByJobId.get(job.id);
    const isAppliedRow = APPLIED_STATUSES.includes(job.status) || Boolean(job.appliedAt) || Boolean(sent);
    if (!isAppliedRow && !li) continue;
    const sentTo = String(sent?.to || "").toLowerCase();
    const sentEmailAddr = sentTo.includes("@") ? sentTo.trim() : "";
    const sentToDomain = extractDomain(sentTo);

    if (isBounce) {
      if (sentEmailAddr && hay.includes(sentEmailAddr)) {
        if (120 > bestScore) { bestScore = 120; best = job; }
      }
      continue;
    }
    // Structured LinkedIn emails require exact company AND compatible title (avoids cross-role overwrites)
    if (li) {
      if (job.status === "Archived") continue;
      const liComp = li.company.toLowerCase().trim();
      const jobComp = String(job.company || "").toLowerCase().trim();
      const exactComp =
        jobComp === liComp ||
        (liComp.length >= 3 && (hasWholePhrase(jobComp, liComp) || hasWholePhrase(liComp, jobComp))) ||
        (normalizeCompany(jobComp).length >= 4 && normalizeCompany(jobComp) === normalizeCompany(liComp));
      if (!exactComp || !isStrongLinkedInTitleMatch(li.title, job.title || "")) continue;
      const sc = 110 + (isAppliedRow ? 15 : 0) + (jobComp === liComp ? 10 : 0);
      if (sc > bestScore) { bestScore = sc; best = job; }
      continue;
    }
    let score = 0;
    let anchor = false;
    if (sentEmailAddr && hay.includes(sentEmailAddr)) { score += 100; anchor = true; }
    if (fromDomain && sentToDomain && !GENERIC_DOMAINS.has(fromDomain) && fromDomain === sentToDomain) { score += 65; anchor = true; }
    const comp = String(job.company || "").trim();
    if (comp.length >= 4 && (hasWholePhrase(subjLower, comp) || hasWholePhrase(fromLower, comp))) { score += 55; anchor = true; }
    else if (normalizeCompany(comp).length >= 4 && fromDomain && fromDomain.includes(normalizeCompany(comp))) { score += 45; anchor = true; }
    if (anchor && score > bestScore) { bestScore = score; best = job; }
  }
  return bestScore >= 45 ? { job: best, score: bestScore } : null;
}

function defaultSinceDate(daysAgo = 90) {
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const d = new Date(Date.now() - daysAgo * 86400000);
  return `${d.getUTCDate()}-${months[d.getUTCMonth()]}-${d.getUTCFullYear()}`;
}

export async function syncEmailOutcomes({ dryRun = false, sinceDate } = {}) {
  loadEnvLocal();
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  const imapHost = process.env.IMAP_HOST || "imap.gmail.com";
  const imapPort = Number(process.env.IMAP_PORT || 993);
  const effectiveSince = sinceDate || process.env.GMAIL_SYNC_SINCE || defaultSinceDate(90);
  if (!user || !pass) return { ok: false, error: "Set GMAIL_USER and GMAIL_APP_PASSWORD in .env.local first." };

  const jobs = loadTracker();
  const sentLog = loadSentLog();
  const sentByJobId = new Map();
  for (const e of sentLog) {
    if (e.jobId && (!sentByJobId.has(e.jobId) || new Date(e.sentAt) > new Date(sentByJobId.get(e.jobId).sentAt))) {
      sentByJobId.set(e.jobId, e);
    }
  }
  const appliedJobs = jobs.filter((j) => APPLIED_STATUSES.includes(j.status) || Boolean(j.appliedAt) || sentByJobId.has(j.id));

  const client = new SimpleImapClient(imapHost, imapPort);
  try {
    await client.connect();
    await client.cmd(`LOGIN "${user.replace(/"/g, '\\"')}" "${pass.replace(/"/g, '\\"')}"`);
    await client.cmd('SELECT "[Gmail]/All Mail"').catch(() => client.cmd('SELECT "INBOX"'));
    const searchRes = await client.cmd(`UID SEARCH SINCE ${effectiveSince}`, { timeoutMs: 30000 });
    const uidLine = searchRes.split(/\r?\n/).find((l) => l.startsWith("* SEARCH")) || "";
    const allUids = uidLine.replace("* SEARCH", "").trim().split(/\s+/).filter((x) => /^\d+$/.test(x));

    const headers = [];
    for (let i = 0; i < allUids.length; i += 60) {
      const batch = allUids.slice(i, i + 60).join(",");
      try {
        const res = await client.cmd(`UID FETCH ${batch} (UID BODY.PEEK[HEADER.FIELDS (FROM TO SUBJECT DATE)])`);
        for (const blk of parseImapBlocks(res)) {
          const hdr = parseHeaders(blk.payload);
          if (!hdr.from && !hdr.subject) continue;
          if (hdr.from && hdr.from.toLowerCase().includes(user.toLowerCase())) continue;
          headers.push({ uid: blk.uid, ...hdr });
        }
      } catch {}
    }
    const candidates = headers.filter((h) => /application|applied|interview|assessment|offer|candidate|candidacy|recruiting|talent|hiring|careers|unfortunately|update|status|thank you|thanks for|linkedin|indeed|reed|totaljobs|cv-library|cwjobs|caterer|gumtree|jooble|adzuna|monster|nhs\.uk|trac\.jobs|glassdoor|ziprecruiter|wellfound|greenhouse|ashby|lever|workday|workable|smartrecruiters|bamboohr|teamtailor|pinpoint|dover|icims|jobvite|recruitee|breezy|ceipal|successfactors|taleo|rippling|jazzhr|comeet|broadbean|undeliverable|delivery status|mailer-daemon|postmaster|leider|absage|malheureusement|lamentablemente|helaas|infelizmente/i.test(`${h.from} ${h.subject}`));
    const bodyMap = new Map();
    const rawMap = new Map();
    for (let i = 0; i < candidates.length; i += 20) {
      const batch = candidates.slice(i, i + 20).map((x) => x.uid).join(",");
      try {
        const res = await client.cmd(`UID FETCH ${batch} (UID BODY.PEEK[TEXT]<0.16000>)`);
        for (const blk of parseImapBlocks(res)) {
          rawMap.set(blk.uid, blk.payload || "");
          bodyMap.set(blk.uid, extractBodyText(blk.payload));
        }
      } catch {}
    }

    const RANK = { Confirmation: 1, "Awaiting Response": 1, Assessment: 3, Interview: 4, "Closed / On Hold": 5, "Not Selected": 5, Bounce: 5, "Interview Lost": 6, Offer: 7 };
    const bestByJobId = new Map();
    const msgs = candidates.map((h) => ({
      uid: h.uid,
      from: h.from || "",
      subject: h.subject || "",
      dateIso: (() => { const d = new Date(h.date || ""); return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString(); })(),
      body: bodyMap.get(h.uid) || "",
      raw: rawMap.get(h.uid) || "",
    })).sort((a, b) => new Date(a.dateIso) - new Date(b.dateIso));

    const labelLinkedIn = String(process.env.GMAIL_LABEL_LINKEDIN || "").toLowerCase() === "true";
    const labelAction = String(process.env.GMAIL_LABEL_ACTION_NEEDED || "").toLowerCase() === "true";
    const linkedInUids = [];
    const actionUids = [];
    const actionByJobId = new Map();
    const pendingActions = [];

    for (const msg of msgs) {
      if (labelLinkedIn && /@(?:[a-z0-9.-]*\.)?linkedin\.com\b/i.test(msg.from)) {
        linkedInUids.push(msg.uid);
      }
      const action = detectActionNeeded(msg.subject, msg.body, msg.from);
      if (action && labelAction) actionUids.push(msg.uid);

      const cls = classifyEmailOutcome(msg.subject, msg.body, msg.from, msg.raw);
      const match = cls.kind !== "ignore" || action ? matchEmailToJobs(msg, jobs, sentByJobId, cls.kind === "Bounce") : null;
      if (action) {
        if (match) actionByJobId.set(match.job.id, { ...action, subject: msg.subject, from: msg.from, dateIso: msg.dateIso });
        pendingActions.push({
          company: match ? match.job.company : msg.from.slice(0, 60),
          title: match ? match.job.title : "",
          type: action.actionType,
          summary: action.actionSummary,
          deadline: action.deadline,
          subject: msg.subject,
          dateIso: msg.dateIso,
        });
      }
      if (cls.kind === "ignore" || !match) continue;
      const finalKind = cls.kind === "Bounce" ? "Email Bounced" : cls.kind;
      const prev = bestByJobId.get(match.job.id);
      if (!prev || (RANK[finalKind] || 0) > (RANK[prev.kind] || 0) || ((RANK[finalKind] || 0) === (RANK[prev.kind] || 0) && new Date(msg.dateIso) >= new Date(prev.dateIso))) {
        bestByJobId.set(match.job.id, { kind: finalKind, reason: cls.reason, from: msg.from, subject: msg.subject, dateIso: msg.dateIso, snippet: msg.body.slice(0, 280) });
      }
    }

    const labeled = { linkedin: 0, actionNeeded: 0 };
    if (!dryRun && host.includes("gmail")) {
      if (labelLinkedIn && linkedInUids.length) {
        await client.cmd('CREATE "LinkedIn"').catch(() => {});
        for (let i = 0; i < linkedInUids.length; i += 25) {
          const b = linkedInUids.slice(i, i + 25).join(",");
          await client.cmd(`UID STORE ${b} +X-GM-LABELS ("LinkedIn")`).catch(() => {});
          await client.cmd(`UID STORE ${b} -X-GM-LABELS (\\Inbox)`).catch(() => {});
        }
        labeled.linkedin = linkedInUids.length;
      }
      if (labelAction && actionUids.length) {
        await client.cmd('CREATE "Job Action Needed"').catch(() => {});
        for (let i = 0; i < actionUids.length; i += 25) {
          const b = actionUids.slice(i, i + 25).join(",");
          await client.cmd(`UID STORE ${b} +X-GM-LABELS ("Job Action Needed")`).catch(() => {});
        }
        labeled.actionNeeded = actionUids.length;
      }
    }

    const summaryCounts = { "Awaiting Response": 0, Interview: 0, Assessment: 0, Offer: 0, "Interview Lost": 0, "Not Selected": 0, "Closed / On Hold": 0, "Email Bounced": 0 };
    for (const j of jobs) {
      const ev = bestByJobId.get(j.id);
      const isApplied = APPLIED_STATUSES.includes(j.status) || Boolean(j.appliedAt) || sentByJobId.has(j.id);
      if (!isApplied) {
        if (ev && ev.kind !== "Confirmation" && j.status !== "Archived") {
          j.status = ev.kind;
          if (!j.appliedAt) j.appliedAt = ev.dateIso;
          j.outcomeReason = ev.reason;
          j.outcomeEmailFrom = ev.from;
          j.outcomeEmailSubject = ev.subject;
          j.outcomeEmailDate = ev.dateIso;
          j.outcomeEmailSnippet = ev.snippet;
          summaryCounts[ev.kind] = (summaryCounts[ev.kind] || 0) + 1;
        }
        continue;
      }
      if (ev && ev.kind !== "Confirmation") {
        j.status = ev.kind;
        j.outcomeReason = ev.reason;
        j.outcomeEmailFrom = ev.from;
        j.outcomeEmailSubject = ev.subject;
        j.outcomeEmailDate = ev.dateIso;
        j.outcomeEmailSnippet = ev.snippet;
      } else if (j.status === "Applied" || j.status === "Awaiting Response") {
        j.status = "Awaiting Response";
        if (ev) { j.outcomeReason = ev.reason; j.outcomeEmailFrom = ev.from; j.outcomeEmailSubject = ev.subject; j.outcomeEmailDate = ev.dateIso; }
        else if (!j.outcomeReason) j.outcomeReason = "No email update yet — awaiting response";
      }
      const act = actionByJobId.get(j.id);
      if (act && !["Not Selected", "Closed / On Hold", "Interview Lost", "Email Bounced"].includes(j.status)) {
        if (!j.actionDoneAt || new Date(act.dateIso) > new Date(j.actionDoneAt)) {
          j.actionNeeded = true;
          j.actionType = act.actionType;
          j.actionSummary = act.actionSummary;
          j.actionDeadline = act.deadline || "";
          j.actionEmailSubject = act.subject;
          j.actionEmailDate = act.dateIso;
        }
      } else if (["Not Selected", "Closed / On Hold", "Interview Lost", "Email Bounced"].includes(j.status)) {
        j.actionNeeded = false;
      }
      summaryCounts[j.status] = (summaryCounts[j.status] || 0) + 1;
    }

    const report = {
      ok: true,
      syncedAt: new Date().toISOString(),
      sinceDate: effectiveSince,
      totalScanned: allUids.length,
      uniqueJobsMatched: bestByJobId.size,
      actionNeededCount: pendingActions.length,
      pendingActions: pendingActions.slice(-25).reverse(),
      labeled,
      summaryCounts,
    };
    if (!dryRun) saveTracker(jobs);
    fs.writeFileSync(OUTCOME_REPORT_FILE, JSON.stringify(report, null, 2), "utf8");
    return report;
  } finally {
    client.close();
  }
}

if (process.argv[1] === __filename) {
  syncEmailOutcomes({ dryRun: process.argv.includes("--dry-run") })
    .then((r) => console.log(JSON.stringify(r, null, 2)))
    .catch((err) => { console.error(err.message); process.exit(1); });
}
