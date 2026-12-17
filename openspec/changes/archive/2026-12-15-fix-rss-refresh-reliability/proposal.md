# Make scheduled RSS refresh reliable

## Why

Production evidence (read-only, 2026-11-30 to 2026-12-01):

- `reader-core` logs `Transaction API error: Unable to start a transaction in the given time.` (Prisma `P2028`) from `POST /cron` for RSS feeds 7–9 times a day. The scheduled tick claims up to 10 due feeds and processes them with `Promise.all`; every feed commits in its own transaction while the per-request Hyperdrive pool has `max: 1`, and the RSS, payment, podcast, YouTube and import jobs of the same cron invocation share that client. A feed whose transaction waits past Prisma's start budget loses that round's result.
- `news.ycombinator.com/rss` (7 subscribers) last succeeded on 2026-11-04 and has failed 32 consecutive refreshes. Requested from Cloudflare's network with the production `fetchFeed` headers, it answers `HTTP 419` with the body `Sorry`; the same request from outside Cloudflare returns the feed. The fallback only recognises Cloudflare challenge responses, so the refusal is recorded as `source_unavailable` and retried every 24 hours with the same result.

## What Changes

- The scheduled tick claims one due feed at a time and finishes it before claiming the next. It stops claiming after a four-minute budget, below the five-minute cron interval; feeds still due wait for the next run. Each claim keeps its existing 90-second lease.
- When the direct request fails to connect or returns a status other than 2xx or 304, the fetch makes the single existing Zyte raw-response attempt, in addition to the existing Cloudflare challenge cases. A 429 or a valid `Retry-After` still never triggers the provider. A feed that the provider also cannot fetch fails as before.

## Capabilities

### Modified Capabilities

- `rss-labs`: periodic refresh is serial and time-bounded; the commercial fallback also covers refused direct responses and failed direct connections.

## Impact

`apps/api` RSS domain and repository code and tests only. No schema, contract, client, dependency or configuration change. A feed refused by its source now costs one Zyte request per refresh attempt instead of none.
