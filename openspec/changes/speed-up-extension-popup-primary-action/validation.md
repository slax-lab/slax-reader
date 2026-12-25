# Verification

## Requested outcome

| Requested outcome | Result |
| --- | --- |
| Save current page appears without a noticeable delay when the popup opens | Verified by the change requester with the 1.17.14 preview, and in the Chromium fixture. A page without a confirmed state still shows the loading indicator, as agreed with the requester. |

## Running environment

Chrome on macOS ran the unpacked Extension in a disposable headless profile. The script opened the real toolbar popup through Chrome DevTools Protocol. The popup, service worker, offscreen document, content script, collector and session storage were real. A loopback fixture supplied the account, web pages, API responses and Web bridge. The fixture answered a bookmark lookup after 400 ms and a reminder read after 150 ms. The baseline build used the source at `09057210`.

Both builds contained the same added probe script in `popup.html`. It recorded each state of the primary slot with the time since the popup document started. This time excludes the interval between the toolbar click and the popup document.

## Time to the primary label

Each value is the median, with the highest value in parentheses. The first three rows use seven openings and the last row uses nine.

| Page state | Before | After |
| --- | --- | --- |
| Unsaved page, confirmed at page load | 595 ms (603 ms) | 24 ms (32 ms) |
| Saved page, confirmed at page load | 599 ms (602 ms) | 31 ms (37 ms) |
| Unsaved page, no confirmed state | 595 ms (600 ms) | 432 ms (447 ms) |
| Unsaved page, confirmed at page load, idle service worker stopped by Chrome | 761 ms (767 ms) | 29 ms (33 ms) |

With a confirmed state, the label was in the first rendered popup frame in every opening. The third row shows the lookup restart: the reminder refresh no longer adds its own delay.

The 400 ms delay is a fixture value. The gain on a real account depends on the size of its library and the state of its bridge.

## Changed scenarios

| Scenario | Result |
| --- | --- |
| Page saved elsewhere after the page-load lookup | Save current page appeared first. Open snapshot replaced it after the background check. |
| URL changed in the page while its lookup was running | The state of the previous URL was not shown. The loading indicator stayed until the new lookup completed. |
| Account changed on the same page | The state of the previous account was not shown. The loading indicator stayed until the new lookup completed. |
| Reopen during a save | The first frame showed Saving. The fixture received one save request. |
| Reopen after the acknowledgement, before the bookmark synced | The first frame showed Already saved. |
| Reminders refreshed during the initial lookup | The result of the first lookup was shown when it completed. |

`node tests/pdf-browser.mjs` passed all 18 checks. It covers PDF upload and URL submission, dismissal and reopening, retry, cancellation, permission instructions, and account and source changes. Its API and Web bridge were substituted.

## Automated checks

- Extension tests: 217 passed.
- `vue-tsc --noEmit` passed.
- ESLint passed for the changed files, except for an import order error in `pdfOperations.ts` line 1. That error is also present at `09057210`.
- `openspec validate --all --strict` passed with 223 items.

## Trial package

The preview profile was built with the public dev configuration for `r.slax.dev`. The ZIP passed its integrity check. The unpacked 1.17.14 build loaded in Chrome and its service worker started. The first trial package kept version 1.17.13, so the change requester could not tell it from the installed build. They still saw a delay with it.

## Local review

Two review rounds followed `REVIEW.md`. These defects were fixed with tests:

- A change of account during opening kept the state of the previous account.
- Open snapshot failed while the bridge was not ready.
- A page that navigated during opening kept the action of the previous URL.
- An intermediate revision let a page-load lookup remove the receipt of a retried save. Only the live popup lookup removes a receipt now, as before this change.

The review also reported that a disabled Already saved status stays after a failed check. That is the specified behavior, and the next opening checks again. The delta spec now states the exception for a recent PDF operation.

## Limits

- The production Web bridge and a real account were not exercised by the agent.
- A page that loads within a fraction of a second after installation can miss its page-load lookup. The popup then shows the loading indicator, as before.
- Firefox was not exercised.

## Hands-on acceptance

The change requester, Luca, tried the preview build on `r.slax.dev` on 2026-12-24.

1. The first package still showed a delay. It had the same version as the installed build, so it was not clear which build ran.
2. The 1.17.14 package had the same feature code and a new version. The requester confirmed that the button appears immediately and approved the pull request.

Two edge-case fixes from the second review round followed this acceptance: the navigation check and the save receipt rule. They do not change the accepted flow. The timing run, the scenario checks and the PDF fixture above used the final code.
