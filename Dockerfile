# Local JobAgent — lightweight self-hosted container (zero browser binaries)
# Note: Dashboard, multi-board Discovery, Cover Letter/Prep drafting, SMTP Apply,
# IMAP Outcome Sync, and live AI Routing all work inside Docker.
# For Playwright Chrome autofill & Tailored PDF CV rendering, run `npm start` on your host.
FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    JOB_COPILOT_PORT=4456 \
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY scripts ./scripts
COPY config ./config
COPY cv ./cv

RUN mkdir -p local_storage_records/tailored_cvs
EXPOSE 4456

CMD ["node", "scripts/server.mjs"]
