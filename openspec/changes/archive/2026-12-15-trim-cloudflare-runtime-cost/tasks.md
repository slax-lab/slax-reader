# Tasks

## 1. Workflow retention

- [x] 1.1 Strip `default_retention` from Workflow rows that `script/deploy/config.ts` rewrites for AI, keep it on Core's rows, and verify with a `test/script/deployPaths.test.ts` case where AI rows lack the key and Core rows keep it.
- [x] 1.2 Let `script/deploy/dev-local.ts` accept `default_retention` on Core's local Crawl row, and verify with a `test/script/devLocal.test.ts` case.
- [x] 1.3 Add `default_retention` (`1 day` / `3 days`) to every `[[workflows]]` row in `deploy/cloudflare/api.toml.example` and update `docs/api/CLOUDFLARE-DEPLOY-CN.md`; verify `pnpm api -- test test/script` passes.
- [x] 1.4 In the private configuration worktree (`chore/workflow-retention`), add the same `default_retention` to every `[[workflows]]` row of `api/dev.toml`, `api/beta.toml`, `api/prod.toml` (and the legacy `api/main.toml` copy), document it in its README, and verify each file still parses with the source deployment validator.

## 2. Three-step article maintenance

- [x] 2.1 In `vectorMaintenanceWorkflow.ts`, drop `article-visible`, verify article visibility at the start of `preference-write`, and replace per-publication `-visible` steps with one `preference-visible`; keep `-retry-write` steps. Verify `test/flow/vectorMaintenanceWorkflow.test.ts` asserts the names `article-write`, `preference-write`, `preference-visible` for a user-plus-Collection event.
- [x] 2.2 Update the visibility-retry tests so an invisible article result fails `preference-write` without calling `applyArticle`, its retry applies exactly once, and an invisible publication retries only `preference-visible`; verify the flow test file passes.
- [x] 2.3 Verify `pnpm api -- test test/script/vectorArchitecture.test.ts` and `test/utils/vectorTaskAuth.runtime.test.ts` still pass, and update any comment that still describes per-publication visibility steps.

## 3. Screenshot key

- [x] 3.1 Change `deriveScreenshotKey` to map `html/<family>/<name>.html` to `screenshot/<family>/<name>.jpg` and reject other shapes; update `test/utils/async.test.ts` for `html/body/`, `html/parse/` and rejected keys and verify it passes.

## 4. Single browser object

- [x] 4.1 Move the screenshot page logic from `entry/objects/screenshotBrowser.ts` into `SlaxBrowser.screenshotFunction` in `utils/browser.ts`, returning `image/jpeg` bytes; verify with a unit test that the response type and status are preserved on success and failure.
- [x] 4.2 Add in-flight task counting to `SlaxBrowser`: delete the alarm at task start, arm it five seconds after the last task ends, close only when idle, and launch without `keep_alive`; verify with a unit test using a fake storage and browser that overlapping tasks keep one browser and the alarm closes it only after both end.
- [x] 4.3 Route every request in `entry/browser/index.ts` to `idFromName('main')` and return screenshot bytes unchanged; verify with a test of the entry handler.
- [x] 4.4 Change `SlaxFetch.screenshot` to read HTML from `OSS`, post it to the `SlaxBrowser` service `/screenshot`, write the JPEG to the derived key and return it; keep ContentValidationWorkflow's fallback lookup. Verify `test/flow/contentValidationWorkflow.test.ts` passes with the new key and fetch contract.
- [x] 4.5 Export `ScreenshotBrowser` in `entry/objects/index.ts` from `entry/retired.ts`, delete `entry/objects/screenshotBrowser.ts`, keep `OBJECT_CLASSES` and `objects-v1` unchanged, and update `test/entry/retired.test.ts` and the bundle-boundary tests; verify `pnpm api -- test test/script/workerTopology.test.ts test/entry` passes.

## 5. Verification and delivery

- [x] 5.1 Run `pnpm api -- typecheck`, `pnpm api -- lint`, `pnpm api -- test` and `pnpm api -- test test/script/layerArchitecture.test.ts`; run `openspec validate --all --strict`.
- [ ] 5.2 Exercise the running environment and record it in `validation.md`: the dev deployment produces `screenshot/body/<uuid>.jpg` for a new capture and its alert card link opens; a new vector maintenance instance shows three steps; `wrangler workflows list` shows the configured retention on dev Workflows; Browser Run sessions for the screenshot close within about ten seconds. Local development has no Browser binding, so screenshot rendering is verified only on dev; record that gap.
- [x] 5.3 Run the `REVIEW.md` local pre-push review (all three passes), resolve Important findings, and confirm the archive sequencing after `split-api-worker-tiers`, `place-vector-search-in-us`, `vector-incremental-repair` and `pull-collection-preferences`.
