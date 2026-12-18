# Validation

## Requested outcome

Saves made with reader-cli are attributed to the `cli` bookmark source instead of `api`: **partial**.

- The CLI sends `User-Agent: reader-cli/<version>` on every API-key request (JSON requests, content requests, heartbeat): **verified** against a local fixture server with the built CLI.
- The API records such a save with source `cli`: **unverified** in a running API. Only the classifier pattern in `apps/api/src/domain/events.ts` was checked against `reader-cli/1.0.3` in isolation. Running the API locally needs secret configuration the agent may not read; the human declined adding this check. Confirmation is expected from production event data after 1.0.3 is published.

## Automated checks

- CLI `pnpm typecheck`: pass.
- CLI `pnpm test` (builds `dist/index.js`, then runs it against a local HTTP fixture that records request headers): 5 passed. The new assertion requires `User-Agent: reader-cli/1.0.3` on every request carrying `X-API-Key`.
- With `api.ts` and `track.ts` reverted to `origin/dev` and the new assertion kept, 1 test fails, so the assertion covers the change.
- CLI `pnpm run test:package`: the standalone `@slax-lab/reader-cli@1.0.3` package installs and runs.
- `openspec validate --all --strict`: pass.

## Not verified

- End-to-end save through a running API and the recorded event source (see above).
- Installed older CLI versions keep sending the default Node agent and remain recorded as `api`; history is not backfilled.
