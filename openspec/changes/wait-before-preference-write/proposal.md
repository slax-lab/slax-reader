# Proposal

## Why

Vectorize applies writes asynchronously in batches. In production, a newly written article vector usually becomes readable only minutes later: of the 97 visibility checks in the 40 most recent production maintenance instances (2026-12-04), 49 passed on the first attempt, 21 passed only on the sixth attempt (about 5 minutes 10 seconds), and 12 never passed, so 12 of 40 instances failed with `vector_mutation_not_visible` and their owner preference never included the article. The current retry budget gives up just as the batch usually lands. The final check that the published preferences are visible protects no later read: nothing in the Workflow reads them afterwards.

## What Changes

- An article event waits 10 minutes after `article-write` (a Workflow sleep) before it publishes owner state, so the article vector has normally been applied before the first visibility check. The wait happens only when the write submitted a Vectorize mutation; relation-only events on existing articles and reused vectors publish right away.
- `preference-write` keeps its leading check that the article result is visible and keeps its retries. With the wait in front, the total time the event allows for the article vector to become readable grows from about 5 minutes to about 15 minutes.
- The trailing `preference-visible` step is removed. A failed publication still gets its own retry-write step.
- An article event therefore runs `article-write`, the wait, `preference-write`, and retry-write steps only for failed publications. Collection and user targets keep their write and visibility steps.

Not in scope: changing the retry policy of other steps, changing Collection or user targets, and changing how relation-only and content events are dispatched.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `preference-maintenance`: the article path waits before publishing owner state and no longer verifies that the published preferences are visible.

## Impact

- Code: `apps/api/src/entry/core/workflows/vectorMaintenanceWorkflow.ts` and `apps/api/test/flow/vectorMaintenanceWorkflow.test.ts`.
- Behavior: owner preferences update at least 10 minutes after an article event instead of as soon as the vector is visible. Preferences feed recommendations only.
- Billing: the sleep is one billed step and the removed check is one fewer, so an article event stays at three billed steps. Failed attempts are not billed steps. The waiting instance uses no CPU or concurrency.
- Sequencing: `preference-maintenance` also has deltas in the unarchived `vector-incremental-repair`, `pull-collection-preferences` and `trim-cloudflare-runtime-cost`. This change archives after them.
- Versions: API only. No CLI, Extension or Mobile package output changes.
