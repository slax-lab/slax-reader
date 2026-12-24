# Tasks

## 1. Lookup restart

- [x] 1.1 Add a failing test in `popupInitialState.test.ts`: a passive refresh during a running lookup must not discard its result, and must cause exactly one more check. Then queue the repeated lookup in `ActionPopup.vue` and verify the test passes.
- [x] 1.2 Verify with tests that a user action, an account change and an explicit retry still invalidate or replace a running lookup.

## 2. Known bookmark state

- [x] 2.1 Store the confirmed state per tab from the page-load and popup lookups, and remove it when the tab closes. Verify with tests that an unready bridge, a changed URL and a changed account neither store nor return a state.
- [x] 2.2 Return the known state with the `open` response. Verify with tests the order for a PDF operation, a save in progress, a readable entry, a save receipt and an unsaved entry.
- [x] 2.3 Use the known state in the popup before it becomes visible, then confirm it. Verify with tests the first rendered state, replacement by a different result, and retention after a failed check.

## 3. Verification and delivery

- [x] 3.1 Run the Extension type check, tests and lint, and `openspec validate --all --strict`. Record the results in `validation.md`.
- [x] 3.2 In Chromium with a delayed bridge fixture, measure the time from popup opening to a visible primary label, before and after the change, with and without a confirmed state. Exercise every scenario changed by the delta and the documented PDF popup flow. Record the results and limits in `validation.md`.
- [x] 3.3 Run the local pre-push review in `REVIEW.md` and resolve Important findings. Ask the change requester whether to increase the Extension version.
- [x] 3.4 Prepare a preview build. Obtain and record human hands-on acceptance before opening the pull request.
