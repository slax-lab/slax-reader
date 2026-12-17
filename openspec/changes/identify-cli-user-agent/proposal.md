# Identify reader-cli requests with a User-Agent

## Why

The API classifies an API-key request as the `cli` bookmark source only when its `User-Agent` matches `reader-cli` (`apps/api/src/domain/events.ts`). The CLI sends only `X-API-Key` and `Content-Type`, so Node's `fetch` sends its default `node` or `undici` agent and every CLI save is recorded as `api`. In the last 30 days no save was attributed to `cli`, which contradicts the event-tracking definition of `cli` as a save initiated by reader-cli.

## What Changes

- Every API request the CLI sends (JSON requests, text content requests, and the heartbeat) carries `User-Agent: reader-cli/<version>`, where `<version>` is the packaged CLI version.
- Server classification is unchanged; it already recognizes this agent.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `reader-cli`: authenticated API requests identify the CLI and its version in `User-Agent`.

## Impact

- CLI: `apps/cli/src/lib/api.ts`, `apps/cli/src/lib/track.ts`, and `apps/cli/test/cli.test.mjs`.
- Saves from installed older CLI versions remain recorded as `api`; history is not backfilled.
- No API, data, Web, Extension, or Mobile change.
