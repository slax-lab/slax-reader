# Tasks

## 1. Reproduction

- [x] 1.1 Describe the reported recording frame by frame and identify the blank interval, its trigger timing and the requests that follow it.
- [x] 1.2 Reproduce on a running page with an owner session and a forced daily token refresh; record DOM presence, account generation and request timing.
- [x] 1.3 Reproduce in the reader-startup lab with a synthetic same-account token rotation; record the baseline blank interval and request counts.

## 2. Fix

- [x] 2.1 Add `useAccountScopeGeneration()` and use it for the reader page's data, guards and remount keys; record the account key with stored detail.
- [x] 2.2 Add a regression test that the scope survives same-account rotation and identity re-checks and advances on account switch and logout.
- [x] 2.3 Let the reader-startup lab's synthetic API answer the token-refresh endpoint with a same-account token.

## 3. Verification and review

- [x] 3.1 In the lab, verify rotation and a failed identity check keep the article and highlights without refetching, and that account switch and logout still clear and reload detail.
- [x] 3.2 Run focused tests, Web typecheck, the Web unit suite and `openspec validate --all --strict`; record results in `validation.md`.
- [ ] 3.3 Human hands-on acceptance of the reader page, recorded in `validation.md` before the pull request leaves draft (`DESIGN.md` §10.2).
- [x] 3.4 Run the `REVIEW.md` local pre-push review and open the task pull request against `dev` with `OpenSpec: keep-reader-on-session-rotation`.
