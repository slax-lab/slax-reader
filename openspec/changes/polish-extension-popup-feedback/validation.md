# Verification

## Running environment

Chrome 158.0.8127.108 on macOS ran the unpacked Extension in a disposable profile. The focused browser fixture opened the real toolbar popup through Chrome DevTools Protocol. The Extension's popup, storage, service worker, content script, and collector were real. The loopback fixture supplied a synthetic account, Web page, API responses, and PowerSync bridge data. The baseline build used `origin/dev` at `94baa16d`.

| Requested outcome | Result | Evidence |
| --- | --- | --- |
| Acknowledged webpage save advances to Open snapshot without a dark flash | Verified by the requester and in the Chromium fixture | The toolbar submitted one ordinary webpage through the collector and kept Already saved while the fixture lookup had no bookmark. When the bridge reported a readable bookmark, the baseline repainted the outgoing status to `rgb(26, 26, 26)` for eight sampled animation frames. After the change, all eight outgoing frames retained the muted saved surface. Both traces kept the Already saved text and never entered the unsaved state. Clicking Open snapshot opened the expected `/b/<id>` in a new tab. A confirmed processing failure still restored the enabled Save current page action. |
| Reminder hover gains vertical clearance without increasing popup height | Verified | With an eligible reminder, the fixed light native popup measured 360 × 260 CSS pixels in both builds. The reminder line stayed at the same vertical position. Its hover area grew from 18 to 26 CSS pixels, with four CSS pixels above and below the text line. Keyboard focus and long subject truncation were also exercised. |
| Bookmark lookup on `/b/<id>` shows visible progress | Verified by the requester and in the Chromium fixture | A delayed reader lookup showed a centered spinner and exposed “Checking save status…” to assistive technology. The slot remained 40 CSS pixels and Inbox stayed enabled. Reduced motion stopped rotation while leaving the indicator in place. Releasing the response showed disabled Already saved. A failed lookup exposed retry and subsequently resolved to Already saved. |

The paired hover and lookup screenshots and the slowed save transition recording show the native popup with fixture data. They use its fixed light appearance and 360px width. Agent-run browser verification used Chromium and the substituted services described above. The change requester independently exercised the preview build.

The documented PDF browser fixture also passed in a disposable Chrome profile. It exercised PDF upload and URL submission, popup dismissal and reopen, recovery and retry, permission instructions, account/source changes, and HTML with a PDF-looking URL. Its API and Web bridge were substituted.

## Automated checks and trial package

- `pnpm extension -- typecheck` passed.
- `pnpm extension -- test` passed with 181 tests passed and 6 skipped.
- ESLint passed for `apps/extension/src/entrypoints/popup/ActionPopup.vue`.
- `pnpm test:extension-tooling` passed with 18 tests.
- `openspec validate --all --strict` passed with 203 items.
- `pnpm extension -- build` passed using the public dev configuration and preview profile for `r.slax.dev`. The ZIP passed archive integrity and manifest checks. The unpacked 1.17.11 build loaded in Chrome and its service worker started.
- The change requester approved the patch version increase from 1.17.10 to 1.17.11 for the dev release workflow. Trial packaging used a local build.

## Hands-on acceptance

On 2026-12-18, the change requester exercised the 1.17.11 preview and confirmed the save transition, reminder hover, and reader lookup fixes. They confirmed that the popup height stayed the same and approved opening the pull request. Acceptance required no further adjustments.
