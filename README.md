# Hevy tools

**Free tools that turn your [Hevy](https://www.hevyapp.com) training log into answers.** They run in your browser, nothing is stored on a server, and every tool has a demo so you can try it without an account.

<a href="https://www.hevyapp.com/?utm_source=deload_planner&utm_medium=badge&utm_campaign=works-with-hevy" target="_blank" rel="noopener"><img src="shared/works-with-hevy-dark.svg" alt="Works with Hevy" width="132" height="52"></a>

[![Watch the 38-second demo](docs/media/deload-demo.gif)](marketing/deload-video/deload-vertical-en.mp4)

<sub>Click the preview for the full video with narration (38 s). Also in Portuguese: [vídeo em português](marketing/deload-video/deload-vertical-pt.mp4).</sub>

### 👉 Try it now: **[hevy.lucafchala.com/deload](https://hevy.lucafchala.com/deload/)** · no account? [open the demo](https://hevy.lucafchala.com/deload/?demo)

## Deload Planner: should I deload, and how?

A *deload* is a lighter training week that lets fatigue drop so you can keep progressing. Most people guess when to take one. This tool reads your Hevy history and tells you.

1. **Connect** with Hevy (or try the demo).
2. **Check.** It compares your history against *your own* usual training block, your falling strength and your rising effort, and says whether a deload is due, and why.
3. **Pick a program.** Your Hevy folders and routines, or your recent workouts.
4. **Get the plan.** Every set, before and after, as cards. Choose Light, Standard, Deep, or build a **Custom** profile (load, reps, sets, total volume). Save it back to Hevy in a "Deload" folder, or copy it.

Heavy low-rep lifts keep their reps and only lose weight; higher-rep work loses weight and reps. A return week eases you back in. English and Português, kg and lb, works on a phone.

> **Honest note.** The percentages are evidence-informed defaults, not a published protocol, and the tool never claims otherwise. Treat them as a starting point and adjust with the Custom profile. Not medical advice.

### Your data

- Sign in with Hevy (OAuth, scopes `read-workout` and `modify-routine`) or use a personal API key.
- Your workouts are processed in your browser. **Nothing is stored on a server.** Tokens live only in the tab's session storage.
- The only server code is a tiny [Cloudflare Worker](worker/index.js) that swaps the OAuth code for a token and forwards `/v1/*` to the Hevy API. It logs and stores nothing.
- [Privacy](https://hevy.lucafchala.com/privacy/) · [Terms](https://hevy.lucafchala.com/terms/)

## For developers and reviewers

| | |
|---|---|
| **Hevy API use** | `GET /v1/workouts` (history), `GET /v1/routines` and `/v1/routine_folders` (programs), `POST /v1/routines` and `/v1/routine_folders` (save the deload into a "Deload" folder). OAuth 2 sign-in with the developer-portal app, plus API-key fallback. |
| **Stack** | Zero-dependency static site (plain ES modules, no build step to develop), one Cloudflare Worker (static assets + OAuth code exchange + API proxy). Node 20+ (22+ to deploy, for `wrangler`). |
| **Tests** | 60+ unit tests (`node:test`), plus browser tests in headless Chromium with the Hevy API mocked (guided flow, custom profile, sign-in, OAuth redirect in another tab, mobile layout). Both run in CI. |
| **Where to look** | [`tools/deload/src/deload.js`](tools/deload/src/deload.js) (plan engine), [`auto.js`](tools/deload/src/auto.js) (when to deload), [`programs.js`](tools/deload/src/programs.js) (grouping and volume), [`worker/index.js`](worker/index.js), [`e2e/`](e2e/deload.e2e.mjs). |
| **Full tool docs** | [tools/deload/README.md](tools/deload/README.md): features, how the plan is computed, CLI, AI-agent skill. |

## Tools

| Tool | What it does | Try it |
|---|---|---|
| **Deload Planner** | Tells you when a deload is due and builds it, scaled to how many reps you normally do. | [hevy.lucafchala.com/deload](https://hevy.lucafchala.com/deload/) |
| _More coming_ | | |

## Run it locally

```
npm start          # http://localhost:8000 (hub at /, tools at /<tool>/); sample data: /deload/?demo
npm test           # unit tests for every tool and the proxy
npm run check      # syntax + HTML references + tests (what CI runs)
npm run e2e        # browser tests (headless Chromium, Hevy API mocked); first: npx playwright install chromium
```

No dependencies for the site itself (plain ES modules, no build step to develop), Node 20+. The dev dependencies are `wrangler`, for deploying (it needs Node 22+), and `playwright`, for the browser tests.

## Layout

```
site/            landing page for the hub, privacy, terms, the not-found page, robots.txt and sitemap.xml (served at /); site/pt/ has the same pages in Portuguese (served at /pt/)
shared/          theme.css, hub.css, legal.css and the favicon, used by every page (served at /shared/ and /favicon.ico)
tools/<name>/    one folder per tool: index.html, styles.css, src/, test/, bin/, docs/, README.md   (served at /<name>/)
worker/          Cloudflare Worker: serves the built site, proxies /v1/* to the Hevy API, and handles /oauth/*
e2e/             browser tests (npm run e2e)
scripts/         serve.mjs (dev server), build.mjs (-> dist/), check.mjs, test.mjs
docs/            deployment notes
marketing/       launch material (videos, copy)
.claude/skills/  agent playbooks (deload-coach)
```

## Adding a tool

1. Create `tools/<name>/` with an `index.html`. Use absolute URLs (`/shared/theme.css`, `/<name>/styles.css`, `/<name>/src/app.js`) so the page works with or without a trailing slash.
2. Put pure logic in `tools/<name>/src/`, tests in `tools/<name>/test/*.test.js`, and a `README.md`.
3. Add a card to `site/index.html` and `site/pt/index.html`, a row to the table above, and the page to `site/sitemap.xml`. Give the page its own `<link rel="canonical">` (`npm run check` looks for both).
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

Security headers (CSP, no framing, `nosniff`) live in `site/_headers` and apply to every static page. `npm start` sends the same ones, so `npm run e2e` fails if a page needs something the policy forbids: no inline `<script>` and no `on*=` attributes.

The proxy only forwards `/v1/*` with your `api-key` or `Authorization` header; it stores and logs nothing.

### "Connect with Hevy" (OAuth)

Create an app at [developers.hevy.com](https://developers.hevy.com) with scopes `read-workout` and `modify-routine` and the redirect URI `https://<your-domain>/deload/` (exact match). Put its **client ID** in `wrangler.toml` (`HEVY_CLIENT_ID`, it is public) and store the **client secret** as a Worker secret, never in the repo or a chat:

```
npx wrangler secret put HEVY_CLIENT_SECRET
```

The Worker's `/oauth/token` route swaps the one-time code for tokens (the secret never reaches the browser); tokens live in the tab's session storage. Without the secret the button is hidden and the API-key and paste options still work.

## Using your own Hevy data

On the hosted site, **Connect with Hevy** is enough. To use a personal API key instead (Hevy Pro, https://developers.hevy.com/), open *Or use a personal API key* on the first step. Your key stays in your browser tab.

## Licence

[MIT](LICENSE). Independent community project, not affiliated with Hevy.
