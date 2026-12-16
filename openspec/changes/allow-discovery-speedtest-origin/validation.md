# Verification · 2026-12-16

## Requested outcome

- Verified locally. A browser comparison running as `https://global.fakeoai.me` can read the anonymous Web Discovery result through the changed handler. The handler continues to vary by origin, uses private, no-store responses, and does not enable credentialed reads.
- Production comparison is pending release. The live Web origin did not send the grant when checked before this PR. The requested deliverable for Slax is a pull request, so no Slax production change was made.

## Running exercise

- Ran the actual TypeScript route in a local H3 HTTP server with production timing policy and the public Discovery backend. An anonymous GET for the exact origin returned 200, the exact allow-origin and timing headers, Vary including Origin, and 24 articles. A different origin and a request without Origin got no grant. For the expired-session case a loopback upstream returned 401 then public JSON. Neither response granted cross-origin access.
- Ran Chrome against a local comparison harness. Playwright mapped the two HTTPS origins to the local H3 handler and a local Wrangler route for the new site. Both routes fetched real anonymous data. Both rounds returned byte-identical JSON and 35 matching public assets per side. Also exercised a changed body and a blocked read using intercepted responses. Both cases excluded the affected rounds. These are integration checks with local routing, not production performance samples.
- The changed route has no Slax UI. No signed-in account, live login, bookmark, comment, highlight or extension integration was exercised because those flows require a separate authenticated development environment. The session and fallback branches used test inputs and a stub backend.

## Automated checks

Used the documented Web development placeholders with an isolated worktree and frozen dependencies.

- `pnpm web -- test tests/unit/server/discovery.spec.ts` passed 14 tests covering exact and invalid origins, missing Origin, session fallback, Authorization, signed-in or personalized results, timing policy and errors.
- `pnpm --filter @apps/slax-reader-dweb exec eslint server/api/discovery.get.ts tests/unit/server/discovery.spec.ts` and `pnpm web -- typecheck` passed.
- `pnpm web -- test` passed 3,698 tests with 3 skipped. `pnpm web -- build` completed with the development profile.
- `pnpm exec openspec validate --all --strict` passed 193 items.
