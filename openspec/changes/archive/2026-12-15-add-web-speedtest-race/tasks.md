# Tasks

## 1. Configuration

- [x] 1.1 Add `assetMirrorUrl` to the Web environment profiles (`https://r-aws.slax.com` for `production`, empty elsewhere), expose it as private runtime config, and add the `/speedtest` route rule (`ssr: false`, `prerender: true`, `robots: false`). Verify with a production-mode build that `dist/speedtest.html` exists and that a beta-profile build has no mirror.

## 2. Race loader

- [x] 2.1 Add `server/utils/speedtestRace.ts` with the inline loader and `injectSpeedtestRace`, and `server/plugins/speedtest-race.ts` that applies it to `/speedtest` only when a mirror is set and no `cdnURL` is configured. Verify with unit tests that the import map, stylesheet, module-preload, prefetch, and entry tags are replaced, other tags are kept, a head without an import map or a build-assets entry is left unchanged, and other paths or a missing mirror leave the HTML untouched.

## 3. Page

- [x] 3.1 Add `app/pages/speedtest.vue` (no layout) showing the summary, per-file results, the cache note, and the disabled state, with English and Chinese strings, styled with `--slax-*` tokens and a horizontally scrollable table.
- [x] 3.2 Allow `/speedtest` without a session in `auth.global.ts`, and return the unavailable PowerSync state on `/speedtest`. Verify with a unit test that a signed-in visit to `/speedtest` creates no database while `/speedtest/extra` starts normally.

## 4. Verification

- [x] 4.1 Run Web lint on changed files, `pnpm web -- typecheck`, `pnpm web -- test`, and `openspec validate --all --strict`.
- [x] 4.2 Exercise a production-mode build served by a local origin and a local mirror: mixed winners, an origin that sends headers first but finishes later, a mirror that is down, and a mirror that stalls; confirm the page starts, every module loads once, the inserted tags are served from the cache, and other pages carry no loader. Check light, dark, and e-ink at desktop, 768 px, and 320 px. Record results in `validation.md`.
- [x] 4.3 Complete the local `REVIEW.md` review and the change requester's hands-on acceptance (`DESIGN.md` §10.2), recording who, when, and what was adjusted in `validation.md`.
