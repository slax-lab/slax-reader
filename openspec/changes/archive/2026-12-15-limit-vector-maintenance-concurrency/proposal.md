# Proposal

## Why

Between 2026-12-09 05:50 and 2026-12-11 05:50 UTC, production `reader-core` logged 464 `Worker exceeded memory limit.` errors, 462 of them from `vector-v5-maintenance-workflow` (321 in the preceding 48 hours). They arrive in bursts: up to 105 in one minute, and many instances share the same millisecond timestamp. Each burst follows a few accounts saving about 20 articles and starring about 15 per minute; every save or star creates its own maintenance instance, and the platform runs them together. Cloudflare's 128 MB memory limit is per isolate rather than per invocation, so instances placed in one isolate exceed it together and are all terminated. Both production versions in that window show the pattern, so it does not come from one release.

Cloudflare Workflows now accepts a per-Workflow `concurrency.limit` (Wrangler 4.127.0 or later; the repository pins 4.127.1). Instances above the limit are queued rather than rejected, and sleeping or waiting instances do not hold a slot. Capping the maintenance Workflow bounds how many instances can run, and so share an isolate, at once.

## What Changes

- Each private environment configuration gives the `VECTOR_V5_MAINTENANCE_WORKFLOW` row `concurrency = { limit = 10 }`, and `deploy/cloudflare/api.toml.example` shows it. Ten is a starting value to tune from the production OOM count and queue time.
- The deployment publishes `concurrency` only in Core's configuration, which defines the Workflow. It removes it from AI's binding to Core's Workflow, because Wrangler rejects `concurrency` on a binding that references another Worker's Workflow (it fails after the upload, in the trigger deployment step).
- Configuration validation rejects a `concurrency` value that is not exactly `{ limit = <positive integer> }` before any remote operation.
- The English, Chinese and Japanese Cloudflare deployment guides describe the setting.

The change requester chose this approach in the conversation on 2026-12-11, after comparing it with lowering per-instance memory and with coalescing a user's events, and asked for a PR.

Not in scope: lowering the memory each instance uses (passing image and PDF URLs to the embedding provider, streaming HTML text extraction, smaller batch constants); coalescing or debouncing a user's events; requiring the setting in deployment checks; limits for other Workflows.

## Capabilities

### New Capabilities

- `workflow-concurrency-limits`: How many vector maintenance instances may run at once, and which Worker's configuration publishes that limit.

### Modified Capabilities

None.

## Impact

- Code: `apps/api/script/deploy/config.ts` and `apps/api/test/script/deployPaths.test.ts`.
- Configuration: `concurrency` on the vector maintenance row of `api/dev.toml`, `api/beta.toml` and `api/prod.toml` in the private configuration repository, plus the public example. It takes effect at the next API deployment that carries it; a deployment without it removes the limit.
- Behavior: during a burst, vector maintenance instances above ten wait in the `queued` state, so a saved or starred article reaches search vectors and recommendation preferences later. Saving, starring and reading are unaffected. Instances already running when the limit is first deployed continue.
- Sequencing: the capability is new, so no unarchived change carries a delta for it.
- Versions: API only. No CLI, Extension or Mobile package output changes.
