# Tasks

## 1. Deployment configuration

- [x] 1.1 In `apps/api/script/deploy/config.ts`, reject a Workflow `concurrency` value other than `{ limit = <positive integer> }` during validation, and remove `concurrency` from AI's Workflow bindings next to `default_retention`; verify `test/script/deployPaths.test.ts` passes.
- [x] 1.2 Extend `test/script/deployPaths.test.ts`: malformed values (zero, fractional, string, extra key, empty table, bare number) fail validation; in the files `writeGenerated` writes from the example configuration, Core's `VECTOR_V5_MAINTENANCE_WORKFLOW` keeps `{ limit = 10 }` and AI's bindings carry no `concurrency`. Verify the new tests fail without the `config.ts` change.
- [x] 1.3 Add `concurrency = { limit = 10 }` to the vector maintenance row of `deploy/cloudflare/api.toml.example`, and describe it in `docs/api/CLOUDFLARE-DEPLOY-EN.md`, `-CN.md` and `-JP.md`.
- [x] 1.4 Generate Core and AI configuration from the example and run `wrangler deploy --dry-run` with the flags of `script/deploy/build.ts` on both; confirm Core carries `[workflows.concurrency]` and AI does not.

## 2. Verification and delivery

- [x] 2.1 Run `pnpm api -- typecheck`, `pnpm api -- lint`, `pnpm api -- test`, `pnpm api -- test test/script/layerArchitecture.test.ts` and `openspec validate --all --strict`.
- [ ] 2.2 Add `concurrency = { limit = 10 }` to the vector maintenance row of `api/dev.toml`, `api/beta.toml` and `api/prod.toml` in the private configuration repository (operator).
- [ ] 2.3 After the first deployment that carries the limit, confirm through the Cloudflare API or dashboard that `vector-v5-maintenance-workflow` reports the limit, and compare `Worker exceeded memory limit.` counts for `VectorMaintenanceWorkflow` over the next 48 hours with the 462 recorded for 2026-12-09 05:50 to 2026-12-11 05:50 UTC; record both in `validation.md`.
- [ ] 2.4 Run the `REVIEW.md` local pre-push review, resolve Important findings, open the PR to `dev`, and close the review loop.
