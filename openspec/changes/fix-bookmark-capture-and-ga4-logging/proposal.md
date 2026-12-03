# Proposal

## Why

Production evidence shows real bookmark losses from provider-specific capture gaps and an invalid YouTube URL that cannot be diagnosed from current logs. GA4 failures are also operationally opaque: the client ignores HTTP error statuses, discards the underlying exception, and reports every thrown failure at error level even though the main request continues successfully.

The change requester requires a narrowly scoped, verifiable fix for these bookmark capture paths and GA4 logging, without changing production data or introducing unrelated infrastructure work.

## What Changes

- Attempt the existing embed capture path when the initial X status lookup returns a successful but empty tweet collection, while preserving current article discovery and provider fallback behavior.
- Preserve provider-specific Weixin failure diagnostics instead of presenting every exhausted fallback as a Zyte timeout, and add a parent-question answer-list fallback for direct Zhihu answers when the answer-detail endpoint fails.
- Reject YouTube watch URLs that lack a valid video ID before creating bookmark state and record safe diagnostic details for rejected save requests.
- Change GA4 delivery failures from `console.error` to `console.log`, include the sanitized underlying error, and detect HTTP failures explicitly. Never log API secrets, credentials, signed URLs, request bodies, or full URLs with query strings.
- Add focused regression and runtime tests for the new behavior and record running-environment evidence, including any provider or production-only verification gap.

## Capabilities

### New Capabilities

- `bookmark-capture-reliability`: YouTube input validation, Weixin provider diagnostics, Zhihu direct-answer fallback, and safe save-failure diagnostics.
- `backend-analytics-telemetry`: GA4 delivery outcome logging at log level with HTTP status handling and sanitized error details.

### Modified Capabilities

- `x-article-capture`: Initial X status lookup failure or empty results must not bypass the existing embed capture attempt before capture is declared failed.

## Impact

- API capture orchestration and external provider adapters for X, Weixin, Zhihu, and YouTube.
- GA4 delivery logging and its tests.
- API regression and Workerd runtime tests, plus `validation.md` evidence.
- No database migration, new runtime dependency, Extension change, production replay, deployment, CDN, RSS, vector-maintenance, or PowerSync change is included.
