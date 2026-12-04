# Tasks

## 1. Workflow

- [x] 1.1 In `vectorMaintenanceWorkflow.ts`, add `step.sleep('wait-article-indexed', '10 minutes')` between `article-write` and `preference-write`, keep the article visibility check and retries inside `preference-write`, keep the retry-write steps for failed publications, and remove `preference-visible`; verify `pnpm api -- typecheck` passes.
- [x] 1.2 Update `test/flow/vectorMaintenanceWorkflow.test.ts`: the article path records `article-write`, a 10-minute sleep, `preference-write`, plus `preference-<kind>-<id>-retry-write` only for failed publications; an invisible article result still fails `preference-write` before `applyArticle`; published projections are not re-verified; Collection and user targets are unchanged. Verify the file passes.
- [x] 1.3 Sweep comments and docs that describe the old article step list and bring them in line; verify `grep` finds no stale `preference-visible` reference outside archived changes.

## 2. Verification and delivery

- [x] 2.1 Run `pnpm api -- typecheck`, `pnpm api -- lint`, `pnpm api -- test`, `pnpm api -- test test/script/layerArchitecture.test.ts` and `openspec validate --all --strict`.
- [x] 2.2 After the dev deploy, have the `slax/deepseek-flash` agent save-trigger evidence checked on dev: a new article instance shows `article-write`, `wait-article-indexed` (sleep, about 10 minutes), `preference-write` passing on its first or an early attempt, and no `preference-visible`; record it in `validation.md`.
- [x] 2.3 Run the `REVIEW.md` local pre-push review, resolve Important findings, open the PR to `dev`, and close the review loop.
- [ ] 2.4 Skip the wait when `article-write` submitted no index mutation, cover relation-only and reused-vector events in the flow test, and confirm on dev that a star toggle runs without the sleep.
