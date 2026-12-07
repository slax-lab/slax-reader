# Proposal

## Why

The Cloudflare bill for the period ending 2026-12-02 charged US$9.60 for Workflow steps, US$2.00 for Workflow state storage and US$3.06 for Browser Run. Most of it comes from mechanics the product does not need: every Workflow keeps finished instances for the 30-day account default, each article vector maintenance instance spends 3+N steps (five in the sampled production instances) on checks that can share steps, and each screenshot session idles for about a minute after its only task. Screenshots also land beside the article body under `html/body/`, so the new `screenshot/` lifecycle rule cannot expire them.

## What Changes

- Every Workflow binding keeps finished instances for one day after success and three days after an error, set per environment in the private configuration. The deployment keeps that setting only on the Worker that defines the Workflow, because Wrangler rejects it on a binding that references another Worker's Workflow.
- Article vector maintenance runs in three steps: article write; owner preference publication, which first confirms the article result is visible; and one visibility check covering every published preference. Collection and user targets keep their two steps. A bulk article backfill uses the same path, so it runs in three steps per article instead of five.
- Screenshots render in the Browser Worker's existing `SlaxBrowser` object through one fixed instance. Core reads the HTML from R2, sends it to Browser, receives the JPEG and writes it to R2. The browser closes five seconds after its last in-flight task ends, instead of 60 seconds after it was last acquired, and new sessions use the platform's default idle timeout.
- `ScreenshotBrowser` in Objects becomes an inert retained-namespace stub, like the ones Core and Edge already export. No Durable Object migration is added.
- Screenshot keys move under `screenshot/`, keyed by the article content path, so the `screenshot-3d` bucket rule (already added to both accounts) expires them after three days.

Not in scope: deleting historical `html/body/*.jpg` objects; deleting finished instances from code; moving the replaced article vector through D1; trimming CrawlWorkflow step outputs; letting article repair skip owner propagation. Preference refresh publishes the stored aggregate rather than recomputing it from article vectors, so skipping propagation would leave owner sums stale. At one-day retention, the D1 handoff and Crawl output trimming would cost more to build than they save.

## Capabilities

### New Capabilities

- `workflow-instance-retention`: How long finished Workflow instances keep their state, and which Worker's configuration publishes that setting.

### Modified Capabilities

- `preference-maintenance`: The article path of the maintenance Workflow groups visibility checks into fewer steps while keeping write and visibility retries separate.
- `content-validation-alerts`: Screenshot storage location and lifetime, and the preview link's expected lifetime.
- `api-worker-topology`: Browser owns screenshot rendering; Objects keeps `ScreenshotBrowser` only as an inert stub.

## Impact

- Code: `apps/api/src/entry/core/workflows/vectorMaintenanceWorkflow.ts`, `utils/browser.ts`, `entry/browser/index.ts`, `entry/objects/*`, `entry/retired.ts`, `infra/external/remoteFetcher.ts`, `utils/async.ts`, `script/deploy/config.ts`, `script/deploy/dev-local.ts`, and their tests.
- Configuration: `default_retention` on each `[[workflows]]` row of `api/dev.toml`, `api/beta.toml` and `api/prod.toml` in the private configuration repository, and in `deploy/cloudflare/api.toml.example`. It takes effect at the next API deployment.
- Operations: the `screenshot-3d` rule already exists on both accounts' `slax-reader-backend` buckets. Instances created before a deployment keep the retention they were created with.
- Sequencing: `api-worker-topology` is carried by the unarchived `split-api-worker-tiers` and `place-vector-search-in-us`, and `preference-maintenance` by the unarchived `vector-incremental-repair` and `pull-collection-preferences`. This change archives after them.
- Versions: API only. No CLI, Extension or Mobile package output changes.
