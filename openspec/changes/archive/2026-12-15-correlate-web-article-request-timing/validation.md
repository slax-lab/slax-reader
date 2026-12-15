# Validation — November 30, 2026

## Baseline and scope

Task branch `fix/correlate-web-article-request-timing` starts at #764 head `fd651bea` under the approved stacked-branch sequence. That baseline archives #696 and adds the living `content-request-diagnostics` spec. The applicable changes are Web server diagnostics and the named API content binding. They have no UI surface or effect on a versioned client package.

## Running Web/Edge/Core exercise

Built the actual Nuxt Pages Worker with the production profile and synthetic public settings. Ran it in local Miniflare/workerd with the real named Edge `ContentEntry`, the real Core `handleContentRequest` and its existing `ContentTiming`. The fixture supplies metadata and infrastructure dependencies and uses local Cache API, R2 and service bindings. The Edge fixture supplies a different platform Ray to exercise precedence. There was no live database, CDN trace, or Cloudflare deployment in this exercise.

Run from the task worktree with `node .local/ray-id-verification/workerd.mjs .local/ray-id-verification/results.json` after the local production-profile Web build. The local harness and structured result are retained under the ignored `.local/ray-id-verification/` directory. Each positive row below used one distinct fixture document Ray, matched verbatim across all three scopes.

| Document path | HTTP / HTML cache response | Web rows | Edge / Core rows | Web phases recorded |
| --- | --- | ---: | ---: | --- |
| Cold SSR | 200 / `store` | 1 | 2 / 2 | cache match, metadata fetch and both R2 phases |
| Warm validated cache | 200 / `hit` | 1 | 2 / 2 | cache match, metadata validation and cached HTML read |
| Stale candidate, then SSR | 200 / `store` | 1 | 4 / 4 | cache match and validation, followed by metadata fetch and both R2 phases |
| Credentialed cache bypass | 200 / no shared-cache status | 1 | 2 / 2 | metadata fetch and both R2 phases |

The direct content endpoint and a document missing its platform Ray emitted no Web document summary. A public internal header was ignored. An unknown article remained HTTP 404 with matching Edge/Core failure statuses and no Web body-read phase. Production-mode responses retained the existing absence of public `Server-Timing` and `x-slax-ray-id`.

The initial running SSR check caught a failure that the boundary unit fixtures missed. The inner Nitro event lost a custom top-level H3 context value. The implementation uses the original Cloudflare Request object to retrieve the request-local timing state. Rebuilding the Pages Worker and rerunning the same check verified both paths now preserve the document Ray.

## Checks and review

- Targeted Web diagnostics, cache isolation and content session suites: 52 tests passed. Full Web suite: 3,494 tests passed and 3 skipped. The runner reported a happy-dom fetch teardown warning and exited successfully.
- Targeted API binding, revocation and diagnostics suites: 26 tests passed. Full API suite: 4,644 tests passed and 169 skipped under the existing suite configuration.
- Web and API typechecks passed. The API check followed Prisma client generation from local schemas. The production-profile Web build passed with synthetic public settings.
- The existing compiled Pages workerd smoke test passed, including the text article and generated Open Graph image.
- OpenSpec strict validation passed for 200 items.
- Targeted Web/API lint reported no errors. The Web lint warning is the pre-existing fixture cast in `shareCacheIsolation.spec.ts`.
- The local review follows `REVIEW.md`. Bugs: the running worker and unit tests cover both entry paths, fallback and denial. Security: the platform Ray is validated at entry, client-provided internal headers are ignored, the new log is restricted to allowlisted fields, and auth and cache checks are preserved. Compliance: the implementation follows the updated design and the local running evidence above. No Important findings were identified in these passes.

## Published environments

Two existing public articles on `r.slax.dev` previously returned `store` then `hit` with CF-Ray on both requests. These are eligible controls after the changed Web and Edge versions arrive. The shared test site has not received this feature build. The repository's normal test deployment follows an independent feature PR merge into `dev`. No production deployment or production acceptance has been performed.
