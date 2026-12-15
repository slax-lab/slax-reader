# Tasks

## 1. Implementation

- [x] 1.1 Remove the post-deployment purge, `CF_ZONE_ID` validation, and hostname mapping from the Web release helper; replace purge tests with a test that releases make no zone requests.
- [x] 1.2 Stop injecting `CF_ZONE_ID` into the Web publication step, rename the step, and update the workflow test and `docs/web/deployment.md`.

## 2. Verification

- [x] 2.1 Run `pnpm test:preflight` and `openspec validate --all --strict`; both must pass. See `validation.md`.
- [ ] 2.2 After merge to `dev`, confirm the Web deploy log ends after deployment confirmation with no purge call, and that `r.slax.dev` serves the new build.
- [x] 2.3 Complete the `REVIEW.md` pre-push review before publishing the PR.
