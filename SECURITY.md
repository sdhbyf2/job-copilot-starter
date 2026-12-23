# Security Policy

**Local JobAgent** is designed to run privately on your own machine with zero cloud database and zero telemetry.

## Security Model
- **Local-only by default:** The server binds to `127.0.0.1:4456`. There is **no login wall** inside the dashboard — do not port-forward `4456` to the public internet. Only set `HOST=0.0.0.0` on a trusted home Wi-Fi or private **Tailscale** network.
- **Secrets stay server-side:** `.env.local`, App Passwords, and AI API keys are read strictly inside Node.js (`scripts/`) and never returned to the browser.
- **Gitignored private data:** `.env.local`, `config/ai-preferences.json`, `cv/`, and `local_storage_records/` (including cookies in `browser_profile/`, tracker data, and tailored PDFs) are excluded via `.gitignore`.
- **Safe Chrome extension (`extension/`):** Manifest V3 with only `activeTab` + `scripting` permissions, triggered only on click, communicating strictly with `http://127.0.0.1:4456/api/add-job`.
- **Safe automation:** Playwright autofill never attempts to solve or bypass CAPTCHAs, anti-bot challenges, or login walls.
- **Anti-hallucination guardrail:** `sanitizeTailoredJson()` blocks AI-generated CV lines that introduce metrics/numbers not present in your source profile.
- **URL validation:** Manual and bookmarked job links accept only `http://` and `https://` URLs.

## Reporting a Vulnerability
Please **do not** open a public issue containing credentials, personal data, or live exploit details.
Instead, use GitHub's **Private Vulnerability Reporting** on `sdhbyf2/local-jobagent` (`Security → Report a vulnerability`), or open a minimal issue asking the maintainer for a private contact channel.

## Supported Versions
Security fixes are shipped on the latest `1.3.x` release.
