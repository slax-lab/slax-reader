# Tasks

## 1. Share and confirm

- [x] 1.1 Resolve the optional requirements-discovery demo and record any resulting requirements before implementing the handoff.
- [x] 1.2 Present typed authentication failures and a localized keep or cancel choice. Verify via native Share tests that signed-in, timeout, and non-authentication error paths retain their behavior.
- [x] 1.3 Connect the App Group handoff to the existing save journal and confirmation host. Verify first sign-in, discard, replay, session replacement, failure, and independence from App Intents availability with existing system-action tests.
- [x] 1.4 Coalesce pending Share links, including receipts from the single-link flow, and use one account-fenced write to accept the displayed batch. Cover deduplication, per-link sequential dispatch, and the failed-only retry in the controller tests.
- [x] 1.5 Present one scrollable Share confirmation with title or URL, progress, and failed-link retry. Exercise it in the mounted host alongside the existing Shortcuts and unavailable-entry paths.

## 2. Verification and review

- [x] 2.1 Exercise the native iOS share panel in Chinese and English, including after terminating the main app. Verify that an authenticated request follows confirmation and retains the source URL and title, and record the evidence or an agent verification gap.
- [x] 2.2 Run the Mobile checks, strict OpenSpec validation, and regression review. Record the Mobile version decision and human hands-on acceptance before opening the pull request.
