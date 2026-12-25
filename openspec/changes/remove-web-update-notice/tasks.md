# Tasks

## 1. Remove update reporting and preserve recovery

- [x] 1.1 Capture the existing top-right prompt on the target branch for the removed-surface visual, recording the trigger, theme and width.
- [x] 1.2 Reduce the notice plugin to route-chunk recovery, disable Nuxt build polling, keep manual chunk events and update comments. Verify with plugin tests covering matching, unrelated and previous-navigation errors and destination URL preservation.
- [x] 1.3 Keep custom PWA registration with an explicit no-op `onNeedReload`; update configuration comments and verify registration, standalone detection and absence of build requests on activation in the PWA tests.
- [x] 1.4 Remove PowerSync notice reporting and the unused version-skew helper and tests. Remove obsolete mocks in the error-log and reconnect suites and verify recovery, fallback and error capture still pass.
- [x] 1.5 Remove both layout mounts, component, composable, notice-only tests and `common.tips.update_notice` from both locales. Search Web, end-to-end tests and current docs for stale references and remove any remaining notice instructions or assertions.

## 2. Verify the Web change

- [x] 2.1 Run `pnpm web -- test`, `pnpm web -- typecheck`, `pnpm web -- lint`, `pnpm web -- build` and `pnpm exec openspec validate --all --strict`; record results in `validation.md`.
- [x] 2.2 Exercise both layouts on a running build at desktop, 768px and narrow widths in light, dark and e-ink. Simulate a newer manifest and worker activation after refresh. Check foreground and timer activity, successful navigation and existing failed-route-chunk recovery. Verify no prompt, new refresh, reload, replacement behavior or console errors.
- [x] 2.3 Record the owner's 2026-12-22 hands-on acceptance with mocked release signals (a real new release cannot be produced locally), including environment, steps, results, Web smoke coverage, adjustments and gaps, in `validation.md` and the PR.
- [x] 2.4 Review the final diff and evidence using the Bugs, Security and Compliance passes in `REVIEW.md` before push and report outstanding findings.
