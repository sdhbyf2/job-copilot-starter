# Using an AI Agent to Customize This Repo

This repository includes [`AGENTS.md`](./AGENTS.md) so AI coding agents (**Antigravity**, **Cursor**, **Claude Code**, **Codex**, **Windsurf**, **VS Code Copilot**) automatically understand the project structure, privacy rules, and how to modify it safely for **your** profession.

## Step 1: Open the Repo in Your Agent IDE
1. Extract the zip (or `git clone https://github.com/sdhbyf2/job-copilot-starter.git`).
2. Open the `job-copilot-starter` folder in your preferred agent tool / IDE.
3. Make sure you have run `npm install` in the terminal at least once.

## Step 2: Copy-Paste Prompts

### A. Initial Personalization (Start Here)
```text
Read AGENTS.md and README.md first. Help me configure this repo for my job search:
- My target role(s): [e.g. Financial Analyst, Product Designer, Nurse, Operations Lead]
- Location / work mode: [e.g. London Hybrid / Remote UK / Remote US]
- Keywords to include: [e.g. SQL, budgeting, forecasting]
- Keywords to exclude: [e.g. Intern, Unpaid, Director]
- My CV file in cv/: [filename.pdf]
- Work authorization / notice period / salary expectation: [your details]

Update config/profile.json with my answers (ask me before guessing any fact),
help me create .env.local without printing any password, and run syntax checks.
```

### B. Add New Job Boards or Filters
```text
Read AGENTS.md. Add [Job Board Name, e.g. Reed / Arbeitnow / Greenhouse / Lever]
to scripts/discover.mjs using my config/profile.json keywords and location.
Deduplicate by company + title + URL, keep zero hardcoded role names, and run a test.
```

### C. Improve Playwright Autofill for a Specific Portal
```text
Read AGENTS.md. Improve scripts/playwright-apply.mjs for [ATS / portal URL] so it
uploads my CV from cv/, fills my config/profile.json details and written answers,
and pauses cleanly at any CAPTCHA, login wall, or unknown required field.
```

### D. Customize Outcome Tracking or Gmail Sync
```text
Read AGENTS.md. Update scripts/gmail-sync.mjs and scripts/server.mjs to:
- [e.g. connect to Outlook/Yahoo IMAP instead of Gmail]
- [e.g. add a new status "Withdrawn" or "Final Round"]
- [e.g. flag "Awaiting Response" roles older than 7 days for follow-up]
Keep the desktop table and mobile card layout responsive and verify with node --check.
```

### E. Build a Separate Portfolio Website (No Chatbot)
```text
Read PORTFOLIO_BUILD_GUIDE.md and config/portfolio.template.json.
In a NEW folder outside this repo called my-portfolio, build a fast, static,
light-editorial personal portfolio website (NO chatbot, NO backend, NO 3D scene)
tailored to my profession using my real details, then verify desktop and mobile.
```

## Safety Checklist When Working With an Agent
- Never paste your Gmail App Password or API keys directly into chat — type them into `.env.local` yourself.
- Confirm `.env.local`, `cv/`, and `local_storage_records/` stay git-ignored before pushing any fork to GitHub.
- Always review answers the agent plans to submit on real job portals or recruiter emails.
- Working with **no paid AI plan**, on **mobile**, or hit a free-tier usage limit (`429`)? See [`MOBILE_AND_FREE_AI_GUIDE.md`](./MOBILE_AND_FREE_AI_GUIDE.md).
