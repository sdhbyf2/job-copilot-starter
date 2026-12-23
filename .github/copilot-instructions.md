# GitHub Copilot Instructions

Read and follow [`AGENTS.md`](../AGENTS.md) as the single source of truth for repository structure, safety/privacy rules, and verification commands.

- Never expose, print, or commit `.env.local`, API keys, App Passwords, `config/ai-preferences.json`, `cv/`, or `local_storage_records/`.
- Keep features role-agnostic (white-collar, blue-collar, trades, entry-level, and remote) with `$0` offline fallbacks intact.
- After editing any `.mjs` file, run `npm test` and `node --check <file>`.
