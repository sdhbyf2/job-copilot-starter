# Contributing to Local JobAgent

Thank you for helping improve this open-source, local-first job tracker!

## Principles
- **Zero mandatory paid APIs** — every core workflow (discovery, autofill, IMAP sync, SMTP send, deterministic cover-letter drafts) must work at **\$0 cost**.
- **Role-agnostic** — keep features useful for *any* profession, not hardcoded to software engineering.
- **Privacy first** — never log passwords, app passwords, tokens, or personal emails; never commit `.env.local` or personal data.
- **Minimal dependencies** — prefer built-in Node.js modules (`node:tls`, `node:http`, `node:test`, `fetch`) whenever practical.

## Local checks before opening a PR
```bash
npm test
node --check scripts/copilot-helpers.mjs
node --check scripts/server.mjs
node --check scripts/gmail-sync.mjs
node --check scripts/email-apply.mjs
node --check scripts/tailor.mjs
node --check scripts/discover.mjs
node --check scripts/playwright-apply.mjs
```

## Ideas welcome
- Additional free, no-login public ATS / job board feeds in `scripts/discover.mjs`
- Improved outcome classification phrases for non-English recruiting emails
- Better form field detection heuristics in `scripts/playwright-apply.mjs`
- Accessibility and mobile layout refinements
