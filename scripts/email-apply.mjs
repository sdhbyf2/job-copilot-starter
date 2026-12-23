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
  appendSentLog,
  getPreferredCvPath,
  loadEnvLocal,
  loadProfile,
  loadSentLog,
  loadTracker,
  saveTracker,
} from "./copilot-helpers.mjs";

const __filename = fileURLToPath(import.meta.url);

function encodeHeader(value = "") {
  const s = String(value || "").replace(/[\r\n]+/g, " ").trim();
  if (/^[\x20-\x7E]*$/.test(s)) return s;
  return `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`;
}

function wrapBase64(buf) {
  return buf.toString("base64").replace(/.{1,76}/g, "$&\r\n").trim();
}

export function buildMimeEmail({ from, to, subject, body, attachmentPath, attachmentFilename }) {
  const boundary = `=_jc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  const safeFrom = String(from || "").replace(/[\r\n]+/g, "").trim();
  const safeTo = String(to || "").replace(/[\r\n]+/g, "").trim();
  const headers = [
    `From: ${safeFrom}`,
    `To: ${safeTo}`,
    `Subject: ${encodeHeader(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `MIME-Version: 1.0`,
  ];
  const textPart = [
    `Content-Type: text/plain; charset="utf-8"`,
    `Content-Transfer-Encoding: base64`,
    ``,
    wrapBase64(Buffer.from(String(body || ""), "utf8")),
  ].join("\r\n");

  if (!attachmentPath || !fs.existsSync(attachmentPath)) {
    return `${headers.join("\r\n")}\r\n${textPart}\r\n`;
  }

  const fileBuf = fs.readFileSync(attachmentPath);
  const safeName = String(attachmentFilename || path.basename(attachmentPath)).replace(/["\r\n]/g, "_");
  const attachPart = [
    `Content-Type: application/pdf; name="${safeName}"`,
    `Content-Disposition: attachment; filename="${safeName}"`,
    `Content-Transfer-Encoding: base64`,
    ``,
    wrapBase64(fileBuf),
  ].join("\r\n");

  return [
    ...headers,
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    ``,
    `--${boundary}`,
    textPart,
    `--${boundary}`,
    attachPart,
    `--${boundary}--`,
    ``,
  ].join("\r\n");
}

function sendRawSmtp({ host, port, user, pass, from, to, mimeMessage }) {
  return new Promise((resolve, reject) => {
    const sock = tls.connect(port, host, { servername: host });
    sock.setTimeout(30000);
    let buf = "";
    let waitResolve = null;
    let waitReject = null;

    const readReply = () =>
      new Promise((res, rej) => {
        waitResolve = res;
        waitReject = rej;
        flush();
      });

    const flush = () => {
      if (!waitResolve) return;
      const lines = buf.split(/\r?\n/);
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        if (/^\d{3} /.test(l)) {
          const reply = lines.slice(0, i + 1).join("\n");
          buf = lines.slice(i + 1).join("\r\n");
          const fn = waitResolve;
          waitResolve = null;
          waitReject = null;
          fn(reply);
          return;
        }
      }
    };

    const fail = (err) => {
      if (waitReject) {
        const fn = waitReject;
        waitResolve = null;
        waitReject = null;
        fn(err);
      } else {
        reject(err);
      }
      try { sock.destroy(); } catch {}
    };

    sock.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      flush();
    });
    sock.on("timeout", () => fail(new Error("SMTP connection timed out")));
    sock.on("error", fail);

    const expect = async (command, expectedPrefix) => {
      if (command !== null) sock.write(`${command}\r\n`);
      const reply = await readReply();
      if (!reply.split("\n").pop().startsWith(expectedPrefix)) {
        throw new Error(`SMTP rejected command (${reply.split("\n").pop().slice(0, 120)})`);
      }
      return reply;
    };

    (async () => {
      await expect(null, "220");
      await expect(`EHLO localhost`, "250");
      await expect(`AUTH LOGIN`, "334");
      await expect(Buffer.from(user, "utf8").toString("base64"), "334");
      await expect(Buffer.from(pass, "utf8").toString("base64"), "235");
      await expect(`MAIL FROM:<${from}>`, "250");
      await expect(`RCPT TO:<${to}>`, "250");
      await expect(`DATA`, "354");
      const dotStuffed = mimeMessage.replace(/\r\n\./g, "\r\n..");
      sock.write(`${dotStuffed}\r\n.\r\n`);
      const accepted = await readReply();
      if (!accepted.split("\n").pop().startsWith("250")) {
        throw new Error(`SMTP message rejected (${accepted.slice(0, 120)})`);
      }
      try { sock.write("QUIT\r\n"); sock.end(); } catch {}
      resolve({ ok: true, reply: accepted.split("\n").pop().trim() });
    })().catch(fail);
  });
}

export async function sendEmailApplication({ jobId, to, subject, body, attachCv = true, dryRun = false }) {
  loadEnvLocal();
  const user = process.env.SMTP_USER || process.env.GMAIL_USER || "";
  const pass = process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || "";
  const host = process.env.SMTP_HOST || "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT || 465);
  const dailyCap = Math.max(1, Number(process.env.AUTO_EMAIL_DAILY_LIMIT || 15));

  const recipient = String(to || "").trim();
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(recipient)) {
    throw new Error("Enter a valid recipient email address.");
  }
  if (!dryRun && (!user || !pass)) {
    throw new Error("Set GMAIL_USER and GMAIL_APP_PASSWORD (or SMTP_USER / SMTP_PASS) in .env.local first.");
  }

  const cutoff = Date.now() - 86400000;
  const sentLast24h = loadSentLog().filter(
    (e) => e.method === "email" && e.result === "accepted" && new Date(e.sentAt || 0).getTime() >= cutoff,
  ).length;
  if (!dryRun && sentLast24h >= dailyCap) {
    throw new Error(`Daily email cap reached (${sentLast24h}/${dailyCap} in the last 24 hours).`);
  }

  const profile = loadProfile();
  const jobs = loadTracker();
  const job = jobId ? jobs.find((j) => j.id === jobId) : null;
  const cvPath = attachCv ? getPreferredCvPath(job, profile) : null;
  const uploadName = profile?.cv?.uploadFilename || (cvPath ? path.basename(cvPath) : undefined);

  const finalSubject = String(subject || (job ? `Application: ${job.title} — ${profile.fullName || ""}`.trim() : "Job Application")).trim();
  const finalBody = String(body || job?.tailoredCoverLetter || profile?.answers?.summary || "").trim();
  if (!finalBody) {
    throw new Error("Email body cannot be empty. Generate a draft or write a short message first.");
  }

  const mimeMessage = buildMimeEmail({
    from: user || profile.email || "you@example.com",
    to: recipient,
    subject: finalSubject,
    body: finalBody,
    attachmentPath: cvPath,
    attachmentFilename: uploadName,
  });

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      to: recipient,
      subject: finalSubject,
      attachedCv: cvPath ? uploadName : null,
      sizeBytes: Buffer.byteLength(mimeMessage, "utf8"),
    };
  }

  const smtpRes = await sendRawSmtp({ host, port, user, pass, from: user, to: recipient, mimeMessage });
  appendSentLog({
    jobId: job?.id || null,
    company: job?.company || "",
    title: job?.title || "",
    method: "email",
    to: recipient,
    subject: finalSubject,
    attachment: cvPath ? uploadName : "",
    result: "accepted",
  });

  if (job) {
    job.status = "Awaiting Response";
    job.appliedAt = new Date().toISOString();
    job.appliedVia = `Direct Email (${recipient})`;
    job.outcomeReason = "Application emailed — awaiting recruiter response";
    saveTracker(jobs);
  }

  return {
    ok: true,
    to: recipient,
    subject: finalSubject,
    attachedCv: cvPath ? uploadName : null,
    smtpReply: smtpRes.reply,
  };
}

if (process.argv[1] === __filename) {
  const args = process.argv.slice(2);
  const get = (flag) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : "";
  };
  sendEmailApplication({
    jobId: get("--job"),
    to: get("--to"),
    subject: get("--subject"),
    body: get("--body"),
    dryRun: args.includes("--dry-run"),
  })
    .then((r) => console.log(JSON.stringify(r, null, 2)))
    .catch((err) => {
      console.error(err.message);
      process.exit(1);
    });
}
