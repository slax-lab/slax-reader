# Validation

## Requested outcome

**Verified:** The Web update notice popup and its triggers were removed from the changed build. The default and blank layouts rendered without an update notice after a simulated newer manifest, `app:manifest:update` hook, Service Worker takeover and foreground/timer activity. The existing failed-route-chunk recovery code remains unchanged in behavior.

**Dependencies:** The build used the repository workspace dependencies and a local static server over the generated Web `dist`. Browser API calls to other origins were blocked; no API, authentication account or production data was used.

## Automated checks

- `pnpm install --frozen-lockfile`: passed.
- `pnpm --filter @apps/slax-reader-dweb type`: passed.
- `pnpm --filter @slax-reader/selection typecheck`: passed.
- `pnpm web -- typecheck`: passed. Nuxt emitted the existing development Turnstile and localhost site-config warnings.
- `NODE_OPTIONS=--no-experimental-webstorage pnpm web -- test`: passed, 306 files passed, 1 skipped; 3,728 tests passed, 3 skipped. Node 26's experimental Web Storage was disabled so happy-dom owns `localStorage`.
- `pnpm web -- lint`: failed on 78 pre-existing repository errors and 454 warnings. The only error in the touched test area is the existing `camelcase` rule at `tests/unit/local-first/powersync-reconnect-backoff.spec.ts:32` for `event_name`; the line was unchanged by this change. Lint over all changed implementation and test files excluding that pre-existing error passed.
- `pnpm web -- build`: passed. Nuxt generated the development Web build and `dist/sw_dev.js`.
- `pnpm exec openspec validate --all --strict`: passed, 212 items passed, 0 failed.
- `pnpm agent:check`: passed, including generated-agent drift, OpenSpec validation and workflow drift checks.
- `git diff --check`: passed.

## Running browser acceptance

Human hands-on acceptance (DESIGN.md §10.2): the owner looked at the change and accepted it on 2026-12-22, with no adjustments requested.

This is a special case: the removed notice only appeared after a real new production release replaced the running build, which cannot be produced in a local environment. Acceptance therefore used mocked release signals (a newer `latest.json`, the `app:manifest:update` hook and a changed Service Worker revision) against the generated build. The owner accepted this mock-based check as the acceptance method for this change.

The mocked run was executed in Chrome 159.0.8154.108 against the generated `apps/web/dist` build served at `http://localhost:3194`.

Steps and observed results:

1. Opened `/email-login` in Chrome and waited for the application and Service Worker to control the page.
2. Served one initial worker revision, then served the same worker with a changed revision and reloaded. The worker `controllerchange` count became 1; the document stayed at two navigations (initial load and the deliberate refresh), so activation caused no additional reload.
3. Simulated a newer `/_nuxt/builds/latest.json?newer=1` response and dispatched the `app:manifest:update` hook. Repeated this across the default and blank layouts at widths 1366px, 768px and 320px in light, dark and e-ink themes. No `.update-notice` element or notice text appeared, and the page marker remained in memory.
4. Dispatched a non-route `app:chunkError`, a visibility change and a 310-second timer advance. No notice appeared, no additional document navigation occurred, and no new console/page errors were recorded.
5. Navigated from the blank layout back to the default layout with the existing in-app router. The route completed with the marker preserved and no notice.

The acceptance did not exercise a real missing route chunk against a deployed multi-build asset set because the local static build has one generated asset set. The existing recovery unit tests cover matched route chunk errors, unrelated errors and errors from a previous navigation.

## Review

The local review covered Bugs, Security and Compliance against `REVIEW.md` before push:

- Bugs: no new findings. Route-chunk recovery keeps the existing `beforeEach`, `app:chunkError` and `router.onError` flow; the new tests cover destination URL preservation and stale errors.
- Security: no new dependencies, network destinations, credentials or data paths.
- Compliance: the implementation matches `OpenSpec: remove-web-update-notice`; the owner's hands-on acceptance and its mock-based method are recorded above.

Human hands-on acceptance: performed by the owner on 2026-12-22 using the mocked release signals above; no adjustments were requested. Full `pnpm web -- lint` remains red on pre-existing repository diagnostics; changed-file lint is green.
