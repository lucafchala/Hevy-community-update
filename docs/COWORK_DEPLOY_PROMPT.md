# Prompt for Claude Cowork: deploy the Deload Planner

Paste everything below the line into a Cowork session that has access to your Cloudflare account (connector or logged-in browser).

---

I want to deploy an open-source static site plus API proxy to Cloudflare Workers on my own domain. Repo: https://github.com/lucafchala/Hevy-community-update (branch `main`, or the open PR branch if it isn't merged yet).

**Goal:** `https://hevy.lucafchala.com/` (tool hub) and `https://hevy.lucafchala.com/deload` (the Deload Planner) are live over HTTPS, and `https://hevy.lucafchala.com/healthz` returns `ok`.

**How the project deploys** (already configured in `wrangler.toml`):
- One Worker (`worker/index.js`) serves the static `dist/` folder and proxies `/v1/*` to `https://api.hevyapp.com`.
- Route: custom domain `hevy.lucafchala.com`. This needs `lucafchala.com` to be a zone in my Cloudflare account.
- Commands: `npm install`, `npm run check`, `npm run build`, then `npm run deploy` (wrangler).

**Steps, in order:**
1. Check that `lucafchala.com` is a zone in my Cloudflare account and that no DNS record already exists for `hevy.lucafchala.com`. If one does, tell me what it is before touching it.
2. Clone the repo, run `npm install` and `npm run check` (expect `check ok` and all tests passing). Stop and tell me if anything fails.
3. **Ask me to confirm** before the first `npm run deploy`, because it publishes publicly on my domain.
4. Deploy. If wrangler needs login, have me complete the browser login myself. Never ask me to paste an API token into chat, and never commit one.
5. Verify, and report each result: `/healthz` returns `ok`; `/` and `/deload/` load; `/deload` redirects to `/deload/`; `/v1/workouts` with no key returns 401; the Deload Planner loads demo data with no console errors; a phone-width view has no horizontal scroll.
6. Do not change `wrangler.toml` routes, add secrets, enable analytics, or touch any other Cloudflare resource unless I ask.

When done, give me the live URLs and anything that failed or looked off.
