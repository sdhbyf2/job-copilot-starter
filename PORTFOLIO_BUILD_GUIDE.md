# Build Your Own Portfolio Website (No Chatbot, Original Design)

Use this guide to build a **clean, fast, original personal portfolio website** for **any profession** (software, data, product, design, finance, healthcare, marketing, engineering, operations, education, etc.) — completely separate from the Job Copilot server and with **no AI chatbot, no voice widget, and no backend API required**.

## Visual Direction (Intentionally Different From a Dark 3D Portfolio)
Choose a crisp, timeless, **light-first editorial layout** — calm, scannable, and easy for recruiters to read in 15 seconds:

- **Theme & Palette:** Warm paper background (`#faf9f6`), pure white cards (`#ffffff`), charcoal ink (`#171717`), muted stone secondary text (`#57534e`), subtle hairline borders (`#e7e5e4`), and **one** restrained accent color suited to your field (e.g. deep cobalt `#1d4ed8`, forest green `#166534`, terracotta `#9a3412`, or slate `#334155`).
- **Typography:** High-contrast serif display headings (e.g. `Instrument Serif` or `Fraunces`) paired with clean sans-serif body text (e.g. `Inter` or `DM Sans`).
- **Layout:** Asymmetric 2-column hero (short headline + headshot/monogram card), generous whitespace, simple numbered case-study rows (`01`, `02`, `03`), timeline experience list, and a direct email/LinkedIn contact footer. **No floating chat bubbles, no WebGL/3D scenes, no cluttered animations.**

## Recommended Pages / Sections (Single-Page or Multi-Page)
1. **Top Navigation (4–5 items max):** Your Name, `Work`, `Experience`, `About`, `Contact`, plus a `Download CV` button.
2. **Hero:** Role headline (1 line), 2-sentence value proposition, location + availability badge, primary CTA (`Download CV` PDF) and secondary CTA (`Email Me` `mailto:`).
3. **Selected Work / Case Studies (3–5 items):** Each item uses a clear **Problem → What I Did → Outcome** structure with 3–4 compact tags and optional live/report/repo links.
4. **Experience Timeline:** Clean chronological list (`Date · Role · Organization · Location`) with 2–3 impact-focused bullets each.
5. **Core Capabilities / Tools:** Grouped into 2–3 scannable categories (no skill percentage bars).
6. **Education & Certifications:** Degree, institution, year, and relevant credentials.
7. **Contact Footer:** Direct `mailto:` email button, LinkedIn URL, location, and optional Calendly/booking link — **no contact-form backend or chatbot needed**.

## Tech Stack (Zero-Backend, Free Hosting)
- **Option A (Simplest):** Single-page **React + Vite** (or **Astro**) static site deployed for free on **Vercel**, **Netlify**, or **GitHub Pages**.
- **Option B (No-code / minimal code):** Plain HTML + CSS + `config/portfolio.template.json` rendered client-side.

## Step-by-Step Build Instructions
1. Fill out **`config/portfolio.template.json`** with your own real name, headline, experience, case studies, skills, education, and links.
2. Put your latest CV PDF in `public/Your_Name_CV.pdf` and a crisp portrait image (optional) in `public/portrait.jpg`.
3. Create a fresh portfolio folder (separate from `job-copilot-starter`):
   ```bash
   npm create vite@latest my-portfolio -- --template react
   cd my-portfolio
   npm install
   ```
4. Build the layout from the copy-paste prompt below (replace the bracketed details with your own profession and color).
5. Run locally (`npm run dev`), check **desktop (1440px)**, **tablet (768px)**, and **mobile (390px)** for zero horizontal scrolling and readable contrast.
6. Verify every link (`mailto:`, LinkedIn, `Download CV` PDF, case study links).
7. Push to GitHub and deploy free on **Vercel** or **Netlify**.
8. Copy your live portfolio URL into `config/profile.json` (`links.portfolio`) so the Job Copilot Playwright autofill inserts it automatically on job portals.

## Copy-Paste Prompt for Any AI Coding Assistant
```text
Build me a fast, responsive, static personal portfolio website using React + Vite
(zero backend, NO chatbot, NO voice assistant, NO 3D/WebGL scenes).

Use a light-first editorial design:
- Background: #faf9f6, cards: #ffffff, ink: #171717, muted: #57534e, border: #e7e5e4
- Single accent color: [pick one, e.g. #1d4ed8 cobalt or #166534 forest]
- Typography: [Fraunces / Instrument Serif] for headings, [Inter / DM Sans] for body
- Sections: Sticky minimalist nav (with Download CV PDF button), asymmetric 2-column
  hero, numbered Selected Work case studies (Problem / Approach / Outcome),
  Experience timeline, grouped Capabilities, Education, and a direct Contact footer
  (mailto + LinkedIn).

Read all content from a single local JSON file (use the schema in
config/portfolio.template.json). Make it print-friendly, accessible (WCAG AA
contrast, keyboard navigation, semantic HTML), SEO-ready (title, meta description,
OpenGraph tags), and responsive from 360px mobile to 1440px desktop.
```

## Pre-Launch Checklist
- [ ] All text is 100% your own verified experience (no placeholders left behind)
- [ ] Zero chatbot, API keys, or private credentials anywhere in the repo
- [ ] `Download CV` opens your clean PDF cleanly in a new tab
- [ ] `mailto:` and LinkedIn links work
- [ ] Tested on mobile (`390px`) with zero horizontal overflow
- [ ] Live URL pasted into `config/profile.json` → `links.portfolio`
