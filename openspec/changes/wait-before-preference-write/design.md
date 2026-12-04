# Design

## Context

See proposal.md - Why. The current article path is `article-write`, `preference-write` (checks the article result is visible, then applies owner state) and `preference-visible` (checks every published projection). Each step uses `limit: 5`, `delay: 10 seconds`, exponential backoff, so a step gives up after six attempts at about 0, 10, 30, 70, 150 and 310 seconds. Production tail sampling on 2026-12-04 measured one maintenance invocation at 55 ms CPU over 161 seconds of wall time, and owner publication in `VectorPreferenceObject` at 29-83 ms CPU.

Cloudflare bills Workflow steps per executed step, including sleeps, and excludes retries from the step count. Sleeping instances use no CPU time and no concurrency. Instance creation has no delayed-start option; `step.sleep` and `step.sleepUntil` are the only way to defer work inside an instance.

## Goals / Non-Goals

**Goals:** publish owner state only after the article vector is normally readable, stop failing articles whose vector takes 5-15 minutes to apply, and keep three billed steps per article event.

**Non-Goals:** waiting on Collection or user targets; changing retry limits; detecting a publication that Vectorize accepted but never applied.

## Decisions

### Sleep 10 minutes after the article write

`await step.sleep('wait-article-indexed', '10 minutes')` sits between `article-write` and `preference-write`, guarded by `written.result.mutationIds.length`: a write that submitted no mutation (a relation-only event on an existing article returns `empty`; a reused unchanged vector is `written` with no mutation) has nothing to wait for, and `verifyRefresh` already passes for it. Ten minutes is about twice the batch interval observed on dev and covers the 5-minute-plus cases that failed in production. With `preference-write` retries after it, the event allows about 15 minutes in total.

- Alternative: retry with a delay function that waits 10 minutes after the first failure. Rejected by the change requester in favour of an explicit wait; it also always spends one failed attempt.
- Alternative: raise `limit` to 7. Rejected: the article check still starts immediately and fails repeatedly while the batch is pending.

### Keep the article check in `preference-write`

Owner publication reads the article's current vector from Vectorize to compute the contribution. If that vector is not readable yet, a new article contributes nothing and a replaced article keeps its old contribution, and the stored token later forces a full owner rebuild. The check costs one read when it passes and protects against a batch that is later than 10 minutes.

### Drop `preference-visible`

Nothing after it reads the published projections, and the next article event republishes them. Removing it keeps the event at three billed steps with the added sleep. The trade-off is that a publication Vectorize accepts but never applies is no longer reported by this Workflow.

### Resumed instances

An instance created before the deploy that already completed `preference-write` replays it from cache, runs the new sleep once, and ends without `preference-visible`. One that had not reached `preference-write` sleeps first and then publishes. Both are correct.

## Risks / Trade-offs

- [Owner preferences lag article events by at least 10 minutes] → Preferences only feed recommendations.
- [A batch later than about 15 minutes still fails the event] → Same failure mode as today with a three times longer budget; the next event for that article republishes.
- [Sleeping instances stay in `waiting` for 10 minutes] → They do not count towards concurrency; retention is one day after completion.

## Migration Plan

Merge into `dev`; the API deploy publishes Core with the new Workflow code. No configuration or data change. Rollback is a revert.
