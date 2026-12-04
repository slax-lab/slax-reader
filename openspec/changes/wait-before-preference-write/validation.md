# Validation

## Scope

Worktree `/Users/daguang/project/slax-reader-vector-wait`, branch `fix/vector-wait-before-preference`, cut from `origin/dev` at `9a900d5c`. The change requester chose the design (wait 10 minutes after the article write, keep the article check in owner publication, drop the trailing projection check) and asked for a PR and a running-environment test.

## Evidence that motivated the change

Read-only, 2026-12-04, with the local Wrangler login:

- Production `vector-v5-maintenance-workflow`, newest 40 instances: 97 visibility checks; 49 passed on the first attempt, 15 on attempt 3-5, 21 on attempt 6 (about 5 minutes 10 seconds), 12 failed all six attempts. 12 of 40 instances errored with `vector_mutation_not_visible`; 11 of those 12 failures were the article check.
- Dev `v5-ca80ac51`: the article was written at 04:17:38 UTC and the check gave up at 04:22:50; at 04:53 `wrangler vectorize get-vectors` returned all six ids with the written `write_token`, so the write had succeeded and only the check timed out.
- Production `wrangler tail reader-core`, 10 minutes: one maintenance invocation used 55 ms CPU over 161 s wall time; owner publication in `VectorPreferenceObject` used 29-83 ms CPU.

## Automated checks

- `pnpm api -- typecheck`: passed.
- `pnpm api -- lint`: 0 errors, 317 existing warnings.
- `pnpm api -- test`: 294 files passed, 21 skipped; 4,732 tests passed, 171 skipped; 0 failed.
- `openspec validate --all --strict`: 216 passed.
- `test/flow/vectorMaintenanceWorkflow.test.ts` (22 tests): the article path records `article-write`, a 10-minute `wait-article-indexed` sleep and `preference-write`; an invisible article result still fails `preference-write` before `applyArticle`, and its retry applies once; only the article result is verified, never the published projections; a failed Collection publication gets `preference-collection-5-retry-write`; Collection and user targets keep two steps.

## Running environment

Pending until the dev deployment of this PR: a new dev save must show `article-write`, the `wait-article-indexed` sleep of about 10 minutes, `preference-write` passing on its first or an early attempt, and no `preference-visible`. Recorded here after the `slax/deepseek-flash` agent checks it.

## Review

Local `REVIEW.md` pre-push review, change-id `wait-before-preference-write`:

- Bugs: no Important findings. An instance that resumes on the new code after `preference-write` replays it from cache, sleeps once and ends; one that had not reached it sleeps first. `applyArticle` stays idempotent by token, so the retry inside `preference-write` cannot double-apply.
- Security: no Important findings; no new input, dependency or data path.
- Compliance: the code matches the proposal, design and delta spec. No UI surface. API only; no CLI, Extension or Mobile version bump.
