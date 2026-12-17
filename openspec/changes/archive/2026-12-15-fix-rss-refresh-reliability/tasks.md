# Tasks

A separate design document is intentionally omitted: the change narrows existing loops and widens one existing fallback condition, with no new mechanism, schema or dependency.

## 1. Serial refresh

- [x] 1.1 Claim one due feed per `claimDue` call (`LIMIT 1`, oldest `next_fetch_at` first) and process claimed feeds one at a time in `RssService.tick` until none is due or the four-minute budget ends. Verify with repository claim-order tests and a service test that checks no two feeds are processed concurrently and that claiming stops at the budget.

## 2. Fallback

- [x] 2.1 In `fetchFeed`, make the single Zyte attempt after a failed direct connection or a direct status other than 2xx/304, keeping 429 and valid `Retry-After` excluded and the attempt limited to one. Verify with refused-status, failed-connection, provider-also-refused, missing-key and 304 tests.

## 3. Verification

- [x] 3.1 Run the RSS and cron tests, the layer architecture test, the API typecheck and lint.
- [x] 3.2 Exercise the fallback against the live Hacker News feed from a running environment and record the result in `validation.md`.
