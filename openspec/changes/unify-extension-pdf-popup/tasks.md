# Tasks

## 1. PDF operation lifecycle

- [x] 1.1 Extend the session operation record and transitions in `pdfOperations.ts`. Verify in `pdfSave.test.ts` that toolbar, shortcut and context-menu attempts share one active submission and that navigation, expiry and account changes isolate receipts.
- [x] 1.2 Add scoped status, progress, completion and cancel messages. Test that only the verified popup controls its source, only the bound frame can report results and copied identifiers or stale owners cannot read or modify a save.
- [x] 1.3 Separate execution from visible feedback in `PdfSave.vue` and `pdfSurface.ts`. Verify hidden execution avoids focus, animation and premature teardown, releases file data and preserves a confirmed result if synchronization fails. Retain the context-menu overlay tests.

## 2. Toolbar integration

- [x] 2.1 Update background dispatch and the popup response so Save starts or joins PDF work without closing the card. Extend readiness tests for HTML at a PDF-looking URL, extensionless PDFs, denied injection, unsupported sources and missing file access.
- [x] 2.2 Add a delayed loopback fixture to `tests/pdf-browser.mjs`. In Chromium dismiss the real popup during checks, during local upload and during online submission. Switch tabs, release each delay with the popup closed and verify one completed request per attempt, exact bytes or original URL, no visible overlay, no focus theft and no extra tab.
- [x] 2.3 Resolve live operations and local receipts before ordinary URL lookup. Test reopening during work, after success and after failure, synced online readiness and processing failure, correct local UID navigation, read-only refresh and absence of local URLs in Web queries.
- [x] 2.4 Render localized progress, Submitted, Saved, View details and Cancel in the action card. Verify that Inbox and reminders remain available, duplicate saves stay disabled, and explicit cancellation releases resources while ordinary dismissal does not.
- [x] 2.5 Integrate permission guidance, Labs, sign-in, protected online source guidance, uncertain outcomes and explicit retry. Verify each recovery path, including no unauthorized local read, no automatic replay and at most one new submission on retry. Update DESIGN.md §4.3 to distinguish toolbar and context-menu surfaces.

## 3. Verification and acceptance

- [x] 3.1 Run `pnpm extension -- typecheck`, `pnpm extension -- test`, `pnpm extension -- build` and `openspec validate --all --strict`. Resolve failures and record results.
- [x] 3.2 Exercise toolbar and Alt+Y in a running browser with both PDF sources. Reopen during work and after completion, follow the reader links, verify failed requests, session changes, source replacement, cancellation and permission recovery, and smoke-test the context menu and ordinary HTML. Record the environment and outcomes in `validation.md`. See its declared coverage gaps for the physical shortcut and context menu.
- [x] 3.3 Verify English and Simplified Chinese, long names, narrow popup bounds, contrast, keyboard order, announcements and reduced motion. Prepare the running extension for the change requester, resolve and reverify adjustments, and record hands-on acceptance before opening a PR.

## 4. Review follow-up

- [x] 4.1 Recover interrupted bound toolbar saves without replay. Check the original executor on return, including when the executor still holds an unacknowledged result.
- [x] 4.2 Reuse a confirmed local receipt for a subsequent context-menu action on the same document and account. Keep the original expiry and online failure retry behavior.
- [x] 4.3 Exercise frame removal after binding, lost completion messages and cross-entry receipt reuse. Record results and update the task PR.
