# Terms of Use, Acceptable Use & Legal Disclaimer

**Effective Date:** December 24, 2026  
**Software:** Local JobAgent (`https://github.com/sdhbyf2/local-jobagent`)  
**License:** [MIT License](./LICENSE)

> **Important Notice:** By downloading, installing, cloning, running, modifying, or using this software (the **"Software"**), you acknowledge that you have read, understood, and agreed to these Terms of Use and Disclaimers in full. If you do not agree, do not use the Software. *(This document is provided for open-source risk reduction and does not constitute formal legal advice.)*

---

## 1. "AS IS" Provision & Disclaimer of All Warranties
The Software is provided strictly **"AS IS"** and **"AS AVAILABLE"**, without warranty of any kind, express, implied, or statutory — including without limitation any warranties of merchantability, fitness for a particular purpose, accuracy, reliability, uninterrupted availability, security, compatibility, non-infringement, or fitness for any employment, legal, or regulatory outcome.

No representation or guarantee is made that:
- the Software will discover every matching job, avoid duplicates, or remain compatible with third-party websites or APIs;
- generated cover letters, CVs, interview answers, emails, or calendar events will be accurate, complete, error-free, or accepted by any employer or recruiter;
- email outcome classification (rejections, interviews, assessments, offers, bounces, or closed roles) will never produce false positives or false negatives; or
- the Software will result in interviews, job offers, sponsorship, or employment.

## 2. Limitation of Liability
To the maximum extent permitted by applicable law, in no event shall the author(s), maintainer(s), contributor(s), copyright holder(s) (`@sdhbyf2`), or affiliated distributors be liable for any direct, indirect, incidental, consequential, special, punitive, exemplary, or aggravated damages whatsoever — including without limitation:
- lost employment opportunities, rejected or missed applications, missed interviews, delayed responses, or loss of income/salary/reputation;
- inaccurate, misleading, hallucinated, fabricated, unverified, or unauthenticated outputs (whether from local templates, user-edited prompts, third-party AI APIs, or external feeds);
- misidentifying a recruitment agency/third-party recruiter as a direct employer (or vice versa), or emailing the wrong recipient or wrong attachment;
- account restrictions, suspensions, bans, rate limits, IP blocks, or charges imposed by any third-party job board, email provider, calendar provider, cloud host, or AI provider;
- API billing charges, token overages, or unintended usage of paid services configured by you;
- data loss, corruption, unauthorized access to your device/LAN/Docker container, or exposure of `.env.local` credentials; or
- any dispute, claim, fine, or regulatory action arising from your use or misuse of the Software.

Where applicable law does not allow the complete exclusion of liability, total aggregate liability shall not exceed **USD $0.00 (zero)** (or the minimum amount permitted by law for free, open-source software).

## 3. User Responsibility & Mandatory Human Review
You retain **sole and exclusive responsibility** for:
- verifying the accuracy, truthfulness, and completeness of **every** CV, cover letter, screening answer, licence/certification claim, work-authorization/visa statement, notice period, salary/pay figure, and email recipient **before sending or submitting**;
- distinguishing between **recruitment agencies / third-party recruiters** and **direct / internal employers** before emailing or applying;
- reviewing all dates, times, and time zones on synced or exported calendar events (`.ics`, Google Calendar, or CalDAV); and
- never submitting false, misleading, or fraudulent credentials or representations to any employer.

Automated drafts, AI outputs, keyword scores, and status classifications are **assistive suggestions only** and must never be treated as verified facts.

## 4. Third-Party Services, AI Providers & Unauthenticated Responses
The Software optionally connects to third-party services that are **not owned, operated, verified, or controlled** by the Software author(s), including:
- Job boards & ATS APIs (e.g., Reed, NHS Jobs, Adzuna, Remotive, Arbeitnow, Himalayas, Greenhouse, Ashby, Lever, custom RSS feeds);
- Email & calendar providers (e.g., Gmail, Outlook, Yahoo, iCloud, Fastmail, Nextcloud, Google Calendar, CalDAV servers); and
- AI model providers (e.g., Ollama, OpenAI, Anthropic, OpenRouter, Groq, Google Gemini).

The author(s) are **not responsible** for:
- the availability, legality, authenticity, accuracy, scam status, or security of third-party job postings, links, recruiter emails, or API responses;
- unauthenticated, spoofed, phishing, or fraudulent emails arriving in your inbox or matched by the IMAP scanner;
- sudden model deprecations, price changes, quota caps, outages, or privacy policy changes by third-party providers; or
- any data sent by you to third-party services you choose to configure.

Always verify job offers, interview links, and employer legitimacy independently before sharing sensitive documents, bank details, or identity proofs.

## 5. Compliance With Laws & Third-Party Terms of Service
You are **solely responsible** for ensuring your use of the Software complies with:
- all applicable local, national, and international laws — including anti-spam / electronic marketing rules (**UK PECR**, **GDPR / UK GDPR**, **US CAN-SPAM**, **CASL**), employment/fraud laws, and computer-access laws;
- the **Terms of Service, robots/access rules, and rate limits** of every website, job board, ATS, email provider, calendar service, and AI platform you interact with; and
- reasonable sending volumes and recipient consent before using SMTP email features.

**Prohibited uses:** You may **not** use the Software to send unsolicited bulk spam, harass recruiters/employers, scrape or access password-protected systems without authorization, impersonate another person, submit fraudulent applications, or bypass/circumvent CAPTCHAs, anti-bot challenges, or authentication gates.

## 6. No Legal, Career, Immigration, Tax, or Financial Advice
Nothing generated by the Software, its templates, documentation, or AI prompts constitutes legal, immigration, visa, right-to-work, HR, employment, tax, or financial advice. Confirm any visa, work-authorization, supplementary-employment, or contract rules with a qualified solicitor, immigration adviser, or relevant government authority.

## 7. Security & Self-Hosting Risk
- The local dashboard includes **no authentication/login wall by default**.
- You are solely responsible for securing your operating system, firewall, `.env.local` file, App Passwords, OAuth tokens, and `browser_profile/` cookies.
- If you bind `HOST=0.0.0.0`, publish Docker ports beyond `127.0.0.1`, or expose the server via tunnels/proxies, you assume **100% of the resulting security and data-exposure risk**.

## 8. Indemnification
To the maximum extent permitted by applicable law, you agree to defend, indemnify, and hold harmless the author(s), maintainer(s), contributor(s), and copyright holder(s) from and against any claims, liabilities, damages, losses, penalties, fines, costs, or expenses (including reasonable legal fees) arising out of or related to: (a) your use or misuse of the Software; (b) content you send, publish, or submit using the Software; (c) your violation of these Terms, any applicable law, or any third-party rights or Terms of Service; or (d) any unauthorized exposure of your self-hosted instance or credentials.

## 9. No Affiliation & Trademarks
Local JobAgent is an independent open-source project and is **not affiliated with, endorsed by, sponsored by, or officially connected to** LinkedIn, Indeed, Reed, NHS, Adzuna, Remotive, Arbeitnow, Himalayas, Greenhouse, Ashby, Lever, Google, Apple, Microsoft, Yahoo, Fastmail, Nextcloud, OpenAI, Anthropic, Groq, OpenRouter, or Ollama. All product names, logos, and brands are the property of their respective owners.

## 10. Third-Party Forks, Modifications & Severability
- The author(s) have **no responsibility or liability** for modified versions, forks, plugins, or deployments created or redistributed by third parties.
- If any provision of these Terms is held invalid or unenforceable by a court of competent jurisdiction, the remaining provisions shall remain in full force and effect.
- These Terms supplement — and do not limit — the disclaimers and liability exclusions in the [MIT License](./LICENSE).
- These Terms may be updated in future repository versions without prior individual notice; continued use constitutes acceptance of the updated Terms.

---

See also: [`PRIVACY.md`](./PRIVACY.md) · [`SECURITY.md`](./SECURITY.md) · [`LICENSE`](./LICENSE)
