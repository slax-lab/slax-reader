# Retry rate-limited overview and tag generation

## Why

Production evidence (read-only, 2026-11-30): bookmark 295296, saved by a subscribed account, records `generate_overview_and_tags` as `failed` with `{"error":{"code":429,"message":"Resource exhausted. Please try again later.", …}}` in `user_logs`, and `reader-core` logs `Failed to create batch task for bookmark 295296` with the same Vertex 429. The bookmark has no overview row, no tags and no summary. Overview and tags are a paid feature generated once when a bookmark is saved; the callback in `UrlParserHandler.processPostHandler` catches any failure, records it and sends an operator alert, and never tries again. A provider rate limit is transient, so a short wait would usually have succeeded.

## What Changes

- When the overview and tag generation for a subscribed account fails with a provider rate limit (HTTP 429), it is retried after 5 seconds and again after 20 seconds. Any other failure, and a third rate limit, keep the existing behaviour: the step is recorded as failed and the operator alert is sent.
- The retry stays inside the existing post-processing step, whose 10-minute timeout covers the added 25 seconds.

## Capabilities

### New Capabilities

- `bookmark-overview-generation`: save-time overview and tag generation for subscribed accounts, starting with its rate-limit retry.

## Impact

`apps/api` `UrlParserHandler` and its tests only. No schema, contract, client, dependency or configuration change. A rate-limited save makes at most two extra provider requests.
