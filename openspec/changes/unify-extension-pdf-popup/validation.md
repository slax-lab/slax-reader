# Verification

## Scope and environment

On 2026-12-16 the Extension ran in Chrome for Testing 160.0.8195.19 on macOS. The automated exercise used a disposable profile, the built MV3 Extension, actual Chrome PDF viewers, real file access, the native toolbar popup and its destruction and recreation, the content script and the background worker. A loopback HTTP receiver, generated PDFs, synthetic session, Labs responses and Web bridge replaced live services. No production account or private source file was used.

## Requested outcomes

- **Verified in the browser fixture — continued local upload.** The receiver held a 7,200,418-byte upload after the first chunk (64,670 bytes in the review run). The test closed the popup and confirmed its target disappeared, changed tabs, reopened and observed disabled Saving, then dismissed it again. The receiver resumed while the popup was closed. It received exactly one upload matching the entire fixture byte for byte. Reopening showed View details. A separate run holding Labs before the first file read produced the same result and opened the expected reader UID route.
- **Verified in the browser fixture — online submission.** A URL with a suffix and an extensionless URL retained their queries. A delayed response survived dismissal and tab changes. A fresh popup showed Submitted, then View details for a readable fixture bookmark. A failed processing snapshot enabled saving again. No save opened a visible source overlay, stole popup focus or added a browser tab.
- **Verified in the browser fixture — recovery.** A malformed online acknowledgement while the popup was closed showed recovery on reopen. A later readable sync result replaced the uncertain outcome with View details. Without a readable result, explicit retry made one new request. Removing the hidden frame before it could bind showed recovery without submission and a single explicit retry succeeded. Labs rejection also survived reopening. Explicit cancellation during a held eligibility check stopped upload. Reloading the source or switching accounts during the check prevented upload. Disabling file access presented the guide without a read or upload. Opening settings, granting access and explicitly saving again succeeded. An HTML document at a PDF-looking path used the HTML collector.
- **Partial — live integration.** Remote ingestion, production authentication, Web reader contents and PowerSync delivery were outside the loopback fixture. The online state was supplied by the fixture. The account-scoped local receipt lasts within the current navigation and the existing bounded session lifetime. Dismissing the popup does not imply recovery across a closed source or browser restart.

## Interaction and coverage

The toolbar uses the fixed light Extension profile at 360 CSS pixels. English and Simplified Chinese file-access guidance fit within native limits and supported keyboard focus and settings navigation. The browser exercise checked truncation of a long Unicode filename without displaying a local path, disabled dot and beam animations under reduced motion, the status region, availability of Inbox, disabled saving state and hidden source frame. The design demo also covered desktop, 768px and narrow hosts. The Extension popup itself does not adopt responsive Web breakpoints or a dark theme.

The automatic browser exercise dispatches Chrome's native action and checks the manifest shortcut. Physical Alt+Y and selecting Chrome's context menu were not automated. The context-menu route and visible overlay behavior are covered by dispatch and surface tests. Screen reader speech was not tested. The isolated interactive Chrome instance uses local sample documents and a loopback service for hands-on checks.

## Review follow-up

The scope review and Claude Opus 5.5 edge-case review identified four issues. The browser exercise covers missing frame recovery and delayed online reconciliation. Operation tests cover sign-in with a pinned context-menu overlay, cleanup on account change and reuse of a confirmed local receipt after the inline overlay closes. The scope reviewer rechecked all four fixes. The primary button defers live announcements to the PDF status text while it is present.

### Executor loss and receipt reuse

On 2026-12-16 the review fixture reproduced a stuck Saving state after a bound frame was removed. Cancel left the button disabled even on reopen. The updated browser test removed the frame after the receiver got each request but before it sent the response. The online popup stayed open and the local popup was closed and reopened. Both showed an uncertain result. Each receiver saw one request until an explicit retry and exactly two after it.

A separate run within the fixture dropped the first two completion messages from the live local frame after a successful upload. Reopening restored View details, removed the hidden frame and left the request count at one. This simulated delivery failure without terminating Chrome's service worker.

Unit tests checked the missing receiver path without an unload event and that normal status reads leave session storage untouched. The operation and overlay tests verified that a valid toolbar receipt retained its original expiry, UID and title without a new read, eligibility check or upload. The physical menu was outside the browser automation.

## Checks

- `pnpm extension -- typecheck` and `pnpm extension -- build` passed with local development origins.
- `pnpm extension -- test` passed all 178 tests across 33 files.
- `CHROME_PATH=<Chrome for Testing> node apps/extension/tests/pdf-browser.mjs` passed with the isolated fixture.
- `openspec validate --all --strict` passed for all 193 items.
- `git diff --check` passed.

## Human review

On 2026-12-16 the change requester approved the proposal and demo, then exercised the implemented Extension and accepted the PDF popup behavior without requesting adjustments. The review fixes above were checked afterwards by the agent.
