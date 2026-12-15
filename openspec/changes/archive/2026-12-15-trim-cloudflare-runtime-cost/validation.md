# Validation

## Scope

Worktree `/Users/daguang/project/slax-reader-cost-trim`, branch `fix/cloudflare-cost-trim`, cut from `origin/dev` at `f58f39c3`. Private configuration worktree `/Users/daguang/project/slax-reader-config-retention`, branch `chore/workflow-retention`, cut from `origin/main` at `d0813b4`. Nothing was committed, pushed or deployed. The change requester asked to start implementation after reviewing the proposal summary, and asked for an independent test run with the `slax/deepseek-flash` agent once it was written.

Operational step taken before implementation, at the change requester's instruction: the lifecycle rule `screenshot-3d` (prefix `screenshot/`, expire after 3 days) was added to the `slax-reader-backend` bucket in both Cloudflare accounts (`f74694cd…` and `52bb95cd…`). `wrangler r2 bucket lifecycle list` afterwards showed the new rule next to the existing `Default Multipart Abort Rule` and, on `52bb95cd…`, `crawl-scratch-ttl`, both unchanged.

## Automated checks

Run on 2026-12-03 in the source worktree, with placeholder database URLs for Prisma client generation only. No secret file was read.

- `pnpm api -- typecheck`: passed.
- `pnpm api -- lint`: 0 errors, 317 warnings. The changed files carry the same 8 warnings before and after the change.
- `pnpm api -- test`: 292 files passed, 21 skipped; 4,713 tests passed, 171 skipped; no failures (final run after all review fixes below). Skips are the existing database-gated integration suites.
- `pnpm api -- test test/script/layerArchitecture.test.ts`: 45/45. The baseline lost only the three entries of the deleted `src/entry/objects/screenshotBrowser.ts`; no entry was added.
- `openspec validate --all --strict`: 214 passed. The `api-worker-topology` INFO about a missing base spec also appears for `place-vector-search-in-us` and clears once `split-api-worker-tiers` is archived.
- `pnpm api -- build --config deploy/cloudflare/api.toml.example`: all six Workers completed Wrangler `--dry-run`.
- `pnpm api -- build` against a temporary owner-only copy of the private `api/prod.toml` with retention added: all six Workers completed `--dry-run`, so Wrangler accepted `default_retention` on Core and its absence on AI. The copy and the generated dry-run output were deleted afterwards.
- The source deployment validator (`readConfig`, `checkDeployment`, `workerConfig`) accepted all four private files; Core rows carry `1 day` / `3 days` and AI rows carry no retention.

Independent run by the `slax/deepseek-flash` agent, read-only, same commands: typecheck pass; lint 0 errors; full suite 4,703 passed; layer test 45/45; the 13 touched test files 138/138, including the Workerd fixed-key route test; OpenSpec 214/214; private configuration check true for all four files; no stray files.

## Behavior covered by tests

- Article maintenance runs `article-write`, `preference-write`, `preference-visible`. An invisible article result fails `preference-write` before `applyArticle`, and its retry applies once. An invisible publication retries only `preference-visible`. A failed publication still gets its own retry-write step before the combined check. Collection and user targets keep two steps.
- `deriveScreenshotKey` maps `html/body/<uuid>.html` to `screenshot/body/<uuid>.jpg` and `html/parse/<name>.html` to `screenshot/parse/<name>.jpg`, and rejects other shapes.
- `SlaxFetch.screenshot` reads the HTML from `OSS`, posts it to the Browser service `/screenshot`, stores the returned JPEG at the derived key, and stores nothing when the HTML is missing or Browser fails.
- `SlaxBrowser` renders screenshots in an isolated context with scripts disabled and public-only requests, returns `image/jpeg`, and closes the context on failure. Overlapping tasks share one launch; the idle alarm is armed five seconds after the last task ends; an alarm during a running task does not close the browser; a task after close launches a new browser. Launch passes no `keep_alive`.
- Objects bundles no puppeteer or screenshot module and exports the inert `ScreenshotBrowser`; Browser bundles `screenshotPage.ts`.
- The deploy script removes `default_retention` from AI's Workflow rows and keeps it on Core's; local development accepts it on Core's Crawl row.

Writing the lifecycle test exposed that two concurrent first tasks each launched a session, which the previous `SlaxBrowser` also did. Launch is now shared.

## Running environment: declared gap

Not verified, because no deployment was authorized and local development has no Browser Rendering binding:

- a real screenshot rendered by Browser Run and stored at `screenshot/body/<uuid>.jpg`, with a working preview link in the alert card;
- a new production-shaped vector maintenance instance showing three steps;
- Workflow retention reported by Cloudflare for instances created after deployment;
- Browser Run session duration after release.

The intended check after the dev deployment: save one article, then confirm the screenshot key in R2, the alert card link, the step list from `wrangler workflows instances describe vector-v5-maintenance-workflow-dev`, and session durations on the Browser Run dashboard. Record the results here before promotion.

## Review

Local `REVIEW.md` pre-push review, change-id `trim-cloudflare-runtime-cost`:

- Bugs: no Important findings. Moving `deriveScreenshotKey` to throwing on unsupported keys only affects ContentValidationWorkflow, which runs only for HTML content keys; a throw fails the screenshot step as an upload failure did before.
- Security: no Important findings. Browser keeps no storage binding; screenshot HTML reaches Browser only from Core's R2 read; public-only request enforcement and disabled scripts are unchanged and covered. No dependency was added. The private configuration diff adds only retention lines and a README section.
- Compliance: the implementation matches the proposal, design, delta specs and checked tasks. Stale comments in ContentValidationWorkflow and the Worker tables in the CN/EN/JP deploy documents were updated. The UI is unaffected, so no hands-on acceptance applies. API only; no CLI, Extension or Mobile version bump is needed.
- Archive sequencing: after `split-api-worker-tiers`, `place-vector-search-in-us`, `vector-incremental-repair` and `pull-collection-preferences`.

## PR review follow-up

The automated PR review reported no Important findings and three Nits, all fixed:

- `deriveScreenshotKey` now runs inside the `take-screenshot` step, so an unexpected key fails only that step and the failure card is still sent.
- `SlaxBrowser` reuses only a session without a `connectionId`, and launches a new session when connecting fails, as the removed `ScreenshotBrowser` did. Covered by a lifecycle test.
- Objects imports the stub through the `@/entry/retired` alias.

Second review round: no Important findings and two Nits. The Browser entry now has its own test (`test/entry/browserEntry.test.ts`): screenshots and headless capture both go to the `main` object, JPEG bytes and content type pass through, and a failed render keeps its status. The unused `SCREENSHOT_BROWSER` bindings that deployment still generates for Core, AI, Browser and Vector are left for a follow-up, as the review suggests; this change keeps the namespace and its stub unchanged.

Third review round: no Important findings and five Nits, all fixed. `validateConfig` now rejects a `default_retention` that is not a positive millisecond count or a Wrangler duration such as `1 day`, before any remote operation (covered in `test/script/deployPaths.test.ts`). The `alarm()` re-arm invariant has a comment, the ContentValidationWorkflow step comment names Core as the R2 reader and writer, and the deploy guides document the `screenshot/` lifecycle prerequisite. The test count in this file and the PR Test plan now come from the same final run below.
