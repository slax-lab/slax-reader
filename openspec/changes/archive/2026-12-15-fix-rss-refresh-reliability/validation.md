# Validation

## Scope

Production access during diagnosis was read-only; no production row, Worker or configuration was changed. The change touches only `apps/api` RSS runtime code and tests. No CLI, Extension, Mobile or Web code, shipped UI, shared package, contract, dependency or build configuration changes, so the package-version question does not apply.

## Production diagnosis (read-only)

- `reader-core`, 2026-11-27 to 2026-12-01 UTC: 16 `P2028` errors from `POST /cron`, each with a different `feedId`; every affected feed refreshed successfully on a later run (`failure_count = 0` in `sr_rss_feed`).
- `sr_rss_feed` `8d51e0b2-…` (`https://news.ycombinator.com/rss`, 7 subscribers): `last_success_at` 2026-11-04 08:18 UTC, `failure_count` 32, `error = source_unavailable`, 30 cached entries.
- A Cloudflare Workers Playground request with the production `fetchFeed` headers returned `419` with body `Sorry` from `news.ycombinator.com/rss` and `200` from `hnrss.org/frontpage`; the same request from outside Cloudflare returned the feed.

## Automated checks

- `pnpm api -- test test/domain/rss/ test/di/cronjob.test.ts`: 5 files, 108 tests passed (new: serial claim order, one feed at a time and budget stop, refused 419/403/500, failed connection, provider also refused, missing provider key, 304 without provider call).
- `pnpm api -- test test/script/layerArchitecture.test.ts`: 45 tests passed.
- `pnpm api -- typecheck`: passed. ESLint and Prettier on the changed files: clean.
- `openspec validate fix-rss-refresh-reliability --strict`: valid.

## Running-environment exercise

`fetchFeed` was executed with real network access (no mocks) from the local workstation, recording every outbound request:

| Case | Outbound requests | Result |
| --- | --- | --- |
| `news.ycombinator.com/rss` (local egress) | direct only | 30 items |
| `httpbin.org/status/419`, provider key set | direct, then one `api.zyte.com/v1/extract` | `source_unavailable` |
| `httpbin.org/status/403`, provider key set | direct, then one `api.zyte.com/v1/extract` | `source_unavailable` |
| `httpbin.org/status/429`, provider key set | direct only | `source_unavailable` |
| `httpbin.org/status/419`, no provider key | direct only | `source_unavailable` |

## Declared gaps

- The provider succeeding for Hacker News was not exercised: the local `.dev.vars` has no Zyte key, so the probe used an invalid key that Zyte rejects, and the local egress is not refused by Hacker News. After deployment, confirm that feed `8d51e0b2-…` records a success on its next scheduled refresh (next due 2026-12-01 17:40 UTC with the current backoff).
- The serial tick was exercised by unit tests only; a full scheduled `/cron` run against local Hyperdrive was not executed. After deployment, confirm that `reader-core` stops logging `P2028` from `POST /cron` for RSS feeds.
