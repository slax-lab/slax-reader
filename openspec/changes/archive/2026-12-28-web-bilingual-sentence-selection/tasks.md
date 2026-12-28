# Tasks

## 1. Reproduce and share the gesture

- [x] 1.1 Add a Web reader regression test that switches from English original to Simplified Chinese translation and then English as target. Confirm the current reader loses preview and click on both bilingual targets but recovers on Turn off translation.
- [x] 1.2 Extract the Web gesture and preview controller, retaining the original monitor for annotations. Run the existing sentence, hint and DwebArticleSelection tests for preview cleanup, punctuation, forward/backward drag, links and marked text.

## 2. Bind to the visible article

- [x] 2.1 Activate the gesture on the visible prose, including the same-language case. Verify the regression test passes and each source or translated click selects only its sentence with one toolbar.
- [x] 2.2 Reset gesture state on mode changes, language replacement and unmount. Test repeated toggles, switching mid-drag, blur, key release and scroll for stale previews, cursors, click suppression or duplicate actions.
- [x] 2.3 Refresh hit testing when translation content arrives. Verify a newly displayed sentence is selectable without reopening translation, pending and retry controls remain usable, and displaced previews disappear.

## 3. Preserve selection actions

- [x] 3.1 Exercise continuous whole-sentence ranges in both drag directions. Assert the exact source A, translation A, source B text and line breaks in Copy and the Chat quote; exclude translation B.
- [x] 3.2 Test the existing bilingual menu with source-only, translated, mixed and unmappable ranges, including a translation between two source runs in a paragraph with an image. Verify annotation actions appear only for eligible original ranges and do not bypass permissions or existing mark state.
- [x] 3.3 Verify a source highlight and comment still resolve to the same original after turning translation off. Test ordinary mark clicks, links and character drags alongside assisted clicks; confirm the existing hint retires after assisted use.

## 4. Verify in the Web reader

- [x] 4.1 Run the affected Web unit and integration suites, Web type checking, targeted lint, whitespace checks and `openspec validate --all --strict`. Record commands and results in the change’s `validation.md`.
- [x] 4.2 Exercise a running HTML snapshot in Chromium and WebKit: repeat the reported language sequence, verify preview in light, dark and e-ink, and check range text, toolbar count, annotation persistence, clipboard and Chat results. Record evidence and any verification gaps per the Definition of Done.
- [x] 4.3 Obtain and record hands-on acceptance of the visible behavior from the change requester before opening a pull request. Complete the local review passes in `REVIEW.md` and resolve Important findings before handoff.
