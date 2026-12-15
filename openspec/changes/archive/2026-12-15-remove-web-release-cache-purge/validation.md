# Validation

## Requested outcome

The Web deploy CI no longer purges the Cloudflare edge cache after a release. Result: **partial**. The helper, workflow, and tests are verified locally; a real release on `dev` has not run yet.

## Commands run

- `pnpm test:preflight`: 146 tests, 144 pass, 0 fail, 2 skipped. The skipped tests are the built-output smoke tests gated by `SLAX_TEST_PAGES_BUILD=1`; this change does not touch the build output they check.
- `node --test tooling/ci-workflow.test.mjs tooling/ci-scope.test.mjs`: 26 pass, 0 fail.
- `pnpm exec openspec validate --all --strict`: 225 passed, 0 failed.

## Exercised

- `tooling/web-pages-deploy.test.mjs` runs `deployWeb` for `dev`, `beta`, and `main` with a fake Wrangler and a fixture Cloudflare API. Each release makes four Pages API requests and no request to `/zones/` or `/purge_cache`. Failed upload and failed final status still fail and clean staged output.
- `tooling/web-pages-workflow.test.mjs` confirms the publish step receives only `CLOUDFLARE_API_TOKEN`.
- CLI entrypoint, `node tooling/web-pages-deploy.mjs deploy`, with synthetic inputs, a fake token, and no `CF_ZONE_ID`: the new helper passes input validation and reaches the Pages project lookup, which Cloudflare rejects with HTTP 400 for the fake account. The same command against the `origin/dev` helper stops with `Missing or invalid CF_ZONE_ID`.

Substituted dependencies: Wrangler and the Cloudflare API are fixtures in the tests; the CLI check used a fake account and token.

## Not verified

- A real Pages release. It needs the `dev` Environment credentials and runs only after this PR merges to `dev`. Task 2.2 covers checking that run's log and `r.slax.dev`.
