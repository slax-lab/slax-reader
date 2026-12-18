## 1. Implementation

- [x] 1.1 Send `User-Agent: reader-cli/<version>` from `request()`, `requestText()` and the heartbeat in `apps/cli/src/lib/api.ts` and `apps/cli/src/lib/track.ts`
- [x] 1.2 Assert the header in the CLI fixture tests
- [ ] 1.3 Verify against a running API that a CLI save is recorded with source `cli` (declared gap: verified the built CLI sends the header to a local fixture server and that the header matches the API classifier pattern; not exercised against a deployed API)

## 2. Release

- [x] 2.1 Bump `@slax-lab/reader-cli` to 1.0.3 (approved by the human)
