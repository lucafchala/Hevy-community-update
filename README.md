# Hevy tools

Free, open-source tools built on your [Hevy](https://www.hevyapp.com) training data. They run in your browser, sign in with Hevy (OAuth) or a personal API key that is
never stored, and every tool has a demo mode so you can try it without an account.

**Live: https://hevy.lucafchala.com**

## Tools

| Tool | What it does | Try it | Docs |
|---|---|---|---|
| **Deload Planner** | Tells you when a deload is due (from your own block length, strength trend and effort) and builds the deload, scaled to how many reps you normally do. | [hevy.lucafchala.com/deload](https://hevy.lucafchala.com/deload) | [tools/deload](tools/deload/README.md) |
| _More coming_ | | | |

[Launch video for the Deload Planner](marketing/deload-video/brag.mp4)

## Run it locally

```
npm start          # http://localhost:8000 (hub at /, tools at /<tool>/); demo data loads automatically
npm test           # unit tests for every tool and the proxy
npm run check      # syntax + HTML references + tests (what CI runs)
npm run e2e        # browser tests (headless Chromium, Hevy API mocked); first: npx playwright install chromium
```

No dependencies for the site itself (plain ES modules, no build step to develop), Node 20+. `wrangler` is the only dev dependency, for deploying.

## Layout

```
site/            landing page for the hub (served at /)
shared/          theme.css and the favicon, used by every page (served at /shared/ and /favicon.ico)
tools/<name>/    one folder per tool: index.html, styles.css, src/, test/, bin/, docs/, README.md   (served at /<name>/)
worker/          Cloudflare Worker: serves the built site and proxies /v1/* to the Hevy API
scripts/         serve.mjs (dev server), build.mjs (-> dist/), check.mjs, test.mjs
docs/            deployment notes
marketing/       launch material (videos, copy)
.claude/skills/  agent playbooks (deload-coach)
```

## Adding a tool

1. Create `tools/<name>/` with an `index.html`. Use absolute URLs (`/shared/theme.css`, `/<name>/styles.css`, `/<name>/src/app.js`) so the page works with or without a trailing slash.
2. Put pure logic in `tools/<name>/src/`, tests in `tools/<name>/test/*.test.js`, and a `README.md`.
3. Add a card to `site/index.html` and a row to the table above.
4. `npm run check`. The build (`scripts/build.mjs`) publishes every folder in `tools/` automatically; `test/`, `bin/`, `docs/` and markdown stay out of the site.

See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## Deploy (Cloudflare)

One Worker serves the site and proxies the Hevy API on the same origin, so there is no CORS to configure.

```
npm install
npx wrangler login
npm run deploy        # builds dist/ and deploys; the domain is set in wrangler.toml
```

The domain must be a zone in your Cloudflare account; `custom_domain = true` creates the DNS record and certificate. Local preview of the exact deployment: `npm run worker:dev`.
To deploy from the browser instead, connect the repo under the Worker's Settings, Builds. An agent can also do it: [docs/COWORK_DEPLOY_PROMPT.md](docs/COWORK_DEPLOY_PROMPT.md).

The proxy only forwards `/v1/*` with your `api-key` or `Authorization` header; it stores and logs nothing.

### "Connect with Hevy" (OAuth)

Create an app at [developers.hevy.com](https://developers.hevy.com) with scopes `read-workout` and `modify-routine` and the redirect URI `https://<your-domain>/deload/` (exact match). Put its **client ID** in `wrangler.toml` (`HEVY_CLIENT_ID`, it is public) and store the **client secret** as a Worker secret, never in the repo or a chat:

```
npx wrangler secret put HEVY_CLIENT_SECRET
```

The Worker's `/oauth/token` route swaps the one-time code for tokens (the secret never reaches the browser); tokens live in the tab's session storage. Without the secret the button is hidden and the API-key and paste options still work.

## Using your own Hevy data

You need Hevy Pro for API access: https://developers.hevy.com/. Each tool's page has a **Hevy** tab: paste your key and connect. Your key stays in your browser tab.

## Licence

[MIT](LICENSE). Independent community project, not affiliated with Hevy.
