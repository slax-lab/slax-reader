# Validation

## Scope and provenance

- Evidence date: 2026-12-10. Change: `add-web-speedtest-race`; branch `feat/frontend-load-race` (created as `feat/web-speedtest-race` and renamed before this pull request, same commits) cut from `origin/dev` at `d2c53b79`; target `dev`. Worktree: `.local/worktrees/web-speedtest`.
- Scope: Web only. `nuxt.config.ts` (environment profile field, private runtime config, `/speedtest` route rule), `server/utils/speedtestRace.ts`, `server/plugins/speedtest-race.ts`, `app/pages/speedtest.vue`, the auth middleware allowlist, the PowerSync client plugin, English and Chinese strings, and unit tests. No API, contract, Extension, Mobile, or CLI change; Web carries no package version (`docs/release/VERSIONING.md`).

## Requested outcome

- **Requested:** a minimal change adding a `/speedtest` page that is the only page whose assets race the two hosts, delivered as a pull request.
- **Result:** `partial`. The page, the race, and the isolation from other pages are verified in a production-mode build against a local origin and a local mirror, and the change requester accepted it hands-on. The real `r.slax.com` / `r-aws.slax.com` pair can only be exercised after deployment, because the mirror serves the deployed build's file names.

## Automated checks

| Command | Result |
| --- | --- |
| `pnpm web -- typecheck` | PASS |
| `pnpm web -- test` | PASS: 293 files passed, 1 skipped; 3621 tests passed, 3 skipped (final source) |
| `npx eslint` on every changed or added Web source and test file | PASS: 0 problems |
| `openspec validate --all --strict` | PASS: 225 items |

New or extended suites: `tests/unit/server/speedtestRace.spec.ts` (head rewrite, untouched heads, path and mirror gating) and three `/speedtest` cases plus a `/speedtest/extra` case in `tests/unit/local-first/powersync-public-startup.spec.ts`.

## Build output

- `SLAX_ENV=production` build with placeholder public URLs on `127.0.0.1:4401`, `CLIENT_ERROR_INGEST_URL=` (no error reports sent), and `NUXT_ASSET_MIRROR_URL=http://127.0.0.1:4402` (Nuxt's built-in runtime-config override, standing in for `https://r-aws.slax.com`). `dist/speedtest.html` is the only HTML file containing the loader (`grep -l slax-speedtest-race dist/*.html`). Its manifest lists the entry, 33 module preloads, and 2 stylesheets; the page carries `noindex, nofollow`; no module script or import map remains in its head.
- `SLAX_ENV=beta` build without the override: `dist/speedtest.html` keeps Nuxt's import map and has no loader; in Chrome the page reads "The asset race is not enabled in this environment, so this page loaded normally from 127.0.0.1:4401." with no page errors.

## Running-environment verification

Environment: Chrome (Playwright `channel: 'chrome'`, headless, a fresh browser context per scenario) against a local Node server that serves the production-mode build as the origin (`127.0.0.1:4401`, Pages-like `immutable` headers for `/_nuxt/`) and the same files as the mirror (`127.0.0.1:4402`, `access-control-allow-origin: *`), plus a fake API (`127.0.0.1:4403`) that accepts telemetry and answers 401 to everything else. Substituted dependencies: both CDNs, the API, and the network. Each scenario shapes `/_nuxt/` responses on the servers and records every request per host and path.

| Scenario | Result |
| --- | --- |
| Mixed: half the files 300 ms slower on the origin, half on the mirror | 20 files used from the origin, 15 from the mirror, each from the host that finished it; all 35 decided in 50 ms; the page mounted once and listed 35 rows; no host received a second request for any file, so the inserted tags were served from the cache; later chunks came from the origin (majority); no page errors |
| Origin sends headers at once but the body 600 ms later; mirror answers after 150 ms | all 35 files used from the mirror, origin requests cancelled; later chunks (`speedtest` page chunk and CSS) and `builds/meta/<id>.json` were requested from the mirror, confirming `cdnURL` and the import map prefix took effect |
| Mirror answers 503 | all files from the origin; page normal; only the expected 503 console messages |
| Mirror never answers | all files from the origin as soon as it finished; mirror requests cancelled; page normal |
| Both hosts hold the first request for one stylesheet | that file fell back to the origin after 10 s with both requests cancelled, and the page started at about 12 s. A first run without cancelling the origin request left the page stuck: the unfinished fetch held the browser cache entry and the fallback stylesheet waited behind it. Fixed by aborting every pending request on timeout, then re-verified |
| Signed in (synthetic session cookie) | page stayed on `/speedtest` and rendered; no sync-credential request, no PowerSync worker or WASM request; the only API call was the existing dashboard metric `GET /m` |
| Repeat visit in the same context | the note reported "at least 20 files came from the browser cache" (the origin-won files; the mirror's cross-origin entries do not expose transfer size) |
| `/` in the same build | no loader and no `__slaxSpeedtest`; the usual redirect to `/login` for a signed-out visitor |

After the pull-request review, a cancelled request whose body was already buffered could still overwrite its cancelled state with a completion time; the loader now ignores results once a file is decided. A fresh production-mode build re-ran the mixed, origin-slow-body, mirror-down, and both-stall scenarios with the same outcomes as above, and every row showed exactly one completed host (or a timeout with both cancelled).

Layout and themes: light, dark, and e-ink (set through the `slax-color-mode` cookie, which applied `data-slax-theme`) at 1280, 768, and 320 px. Text and accent colors followed the theme tokens (light text `rgb(26, 24, 20)`, dark `rgb(232, 226, 216)`, e-ink `rgb(0, 0, 0)` on white); no width overflowed the document; at 320 px the table scrolls inside its bordered container. The first captures showed the global `body::before` ambient gradient painted over the page; the page root is now positioned like the login page and re-captured.

## Not verified

- The real `r.slax.com` and `r-aws.slax.com` pair, real mainland networks, and browsers other than Chrome: the mirror only serves the deployed build, so this needs a deployment.
- Safari and Firefox import-map behavior with dynamically inserted maps was not exercised.

## Review and acceptance

- Local `REVIEW.md` review (Bugs, Security, Compliance) before push: no Important findings after the timeout fix above. Cookies are never sent to the mirror (`same-origin` credentials and `crossorigin="anonymous"` tags); the inline manifest contains only build paths and the configured mirror, with `<` escaped.
- Human hands-on acceptance (`DESIGN.md` §10.2): the change requester, 2026-12-10, opened `/speedtest` in the prepared environment (the production-mode build on `127.0.0.1:4401` with the local mirror on `127.0.0.1:4402` in the mixed-winner mode; the servers recorded 341 asset requests across both hosts between 12:15:43 and 12:15:58 local time) and accepted it in conversation. No adjustments were requested.
