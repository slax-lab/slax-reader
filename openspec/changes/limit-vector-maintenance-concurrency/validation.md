# Validation

## Scope

Worktree `.local/worktrees/limit-vector-maintenance-concurrency`, branch `fix/limit-vector-maintenance-concurrency`, cut from `origin/dev` at `a18c15e1`. The change requester asked for the per-Workflow concurrency limit ("plan 1") as a PR.

Requested outcome: production vector maintenance stops failing with `Worker exceeded memory limit.` during bursts of saves and stars. Result: **unverified**. It needs the limit in the private configuration and an API deployment, which this PR does not perform. The component outcome, generated deployment configuration, is verified below.

## Evidence that motivated the change

Read-only queries on 2026-12-11 through the Workers Observability telemetry API and the production business-event database. Window: 2026-12-09 05:50 to 2026-12-11 05:50 UTC.

- `reader-core` logged 580 error rows; 464 were `Worker exceeded memory limit.`, 462 from `VectorMaintenanceWorkflow` and 2 from `ContentValidationWorkflow`. The preceding 48 hours had 321.
- The OOM rows split across both production versions in the window (`654f2313…` 237, `9d648da4…` 223, `d486c963…` 4).
- 12-hour buckets: 237, 0, 227, 0. The minute with the most rows had 105 (2026-12-10 07:49-07:51 UTC), and many rows share one millisecond timestamp.
- In 07:46-07:52 UTC on 2026-12-10, two accounts created in the same millisecond logged 17-24 `bookmark_add` and 14-17 `star` events per minute; on 2026-12-09 09:00-09:08 UTC, two to three accounts logged 87 saves and 82 stars.
- `slax-read-backend` and `reader-core` returned no 5xx in the window; the failures were background Workflow instances.

## Automated checks

- `pnpm api -- test test/script/deployPaths.test.ts`: 44 passed. With `config.ts` replaced by its `origin/dev` version, the seven new cases failed (six malformed values, and the written Core/AI files from `writeGenerated` plus `parse`), so they exercise the change.
- `pnpm api -- test test/script/layerArchitecture.test.ts`: 45 passed.
- `pnpm api -- typecheck`: passed.
- `pnpm api -- lint`: 0 errors, 317 existing warnings, none in `script/deploy/config.ts`.
- `pnpm api -- test`: 295 files passed, 21 skipped, 3 failed; 4,797 tests passed, 201 skipped, 0 failed. The three failed files (`test/infra/collectionPublishedOrder.test.ts`, `test/infra/subscriptionTelemetryLogs.test.ts`, `test/domain/newsletter/setup.test.ts`) timed out after 10 s in a `beforeAll` that starts PGlite, before any test ran; none imports the deployment configuration. Run on their own, all three passed (30 tests).
- `openspec validate --all --strict`: 230 passed.

The worktree's Prisma clients were generated with `prisma generate` and synthetic database URLs; no environment or secret file was read.

## Generated configuration and Wrangler

Core and AI configuration were generated from `deploy/cloudflare/api.toml.example` with `writeGenerated` and built with `wrangler deploy <entry> --tsconfig apps/api/tsconfig.json --dry-run --env-file <empty> --config <generated> --outdir <tmp>`, the flags of `script/deploy/build.ts`, using the pinned Wrangler 4.127.1.

- Core: `[workflows.concurrency] limit = 10` on `VECTOR_V5_MAINTENANCE_WORKFLOW`, no other Workflow carries it; dry-run exited 0 with no warning about the field.
- AI: the binding has `script_name = "reader-core"` and no `concurrency`; dry-run exited 0.
- AI with `concurrency` added back by hand also passed dry-run. Wrangler 4.127.1 checks the rule later: `wrangler-dist/cli.js` throws `Workflow "…" has "concurrency" configured but references external script "…"` in the trigger deployment step, after the upload. Without the removal, a real AI deployment would fail at that point.

## Running environment

Not verified, because it needs a deployment:

- Cloudflare reporting the limit on `vector-v5-maintenance-workflow`, and instances above ten showing `queued`.
- The OOM count for `VectorMaintenanceWorkflow` over the 48 hours after deployment, compared with 462.
- The private configuration repository has to carry `concurrency = { limit = 10 }` in `api/dev.toml`, `api/beta.toml` and `api/prod.toml` first (task 2.2).

## Review

Local `REVIEW.md` pre-push review, change-id `limit-vector-maintenance-concurrency`:

- Bugs: no Important findings. `selectEnvironment` replaces `workflows` wholesale for `[env.*]`, so each environment's own rows must carry the limit, as the deployment guides say. Bootstrap publication drops `workflows` entirely and is unaffected. Local development generates Core's configuration with the same setting; a local development run was not started to check it.
- Security: no Important findings; no new input, dependency, credential or data path.
- Compliance: the diff matches the proposal and delta spec. No UI surface. API only; no CLI, Extension or Mobile version bump.
