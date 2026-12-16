# Tasks

## 1. Sentence helper

- [x] 1.1 Add the Web sentence helper (offset mapping, sentence at offset, sentence range at point, context for a range, more-than-one-word check) and verify Vitest cases cover Chinese and English sentences, trailing closing quotes, text split by `slax-mark` elements, multi-sentence ranges, and whole-sentence ranges returning no context

## 2. Chat sentence context

- [x] 2.1 Add optional `context` to `QuoteData` in the package types and the Web Chat type, verify the Extension type check still passes, and fill it in the Dweb Chat branches for new selections and existing highlights, and verify a Vitest case that a partial selection yields `before`/`after` and an image selection yields none
- [x] 2.2 Render context in the Chat draft quote and sent bubble with the selection emphasized and a revert action on the draft, using semantic tokens in light, dark, and e-ink, and verify a component test for both render modes and the revert action
- [x] 2.3 Send `quote_context` from `apps/web/app/utils/chatbot.ts` only when context is present, and verify a unit test of the request body with and without context
- [x] 2.4 Accept optional `quote_context` in the aigc controller and assemble the labeled selection-and-context prompt in the AIGC domain with wording in `const/prompt.ts`, and verify API tests that model input is unchanged without context and labeled with context
- [x] 2.5 Run `pnpm api -- test test/script/layerArchitecture.test.ts` and verify it passes

## 3. Key-assisted selection and preview

- [x] 3.1 Add Alt/Option click and drag sentence selection to `DwebArticleSelection` and open the existing toolbar on release, and verify Vitest DOM tests for click, forward, backward, and cross-paragraph drags and that an ordinary drag is untouched
- [x] 3.2 Add the held-key sentence preview and pointer cursor with cleanup on key release, blur, and drag start, and verify Vitest DOM tests for show, follow, and clear

## 4. Hint

- [x] 4.1 Add the hint below the toolbar in the menus custom element with platform key label, dismiss action, status role, and `en`/`zh` strings, and verify a component test for the label per platform and dismissal
- [x] 4.2 Add the single-integer hint state with the more-than-one-word trigger, three-display limit, and retirement on key-assisted selection or dismissal, and verify unit tests for each rule and for unavailable storage
- [x] 4.3 Verify hint label contrast in light, dark, and e-ink with existing tokens and record measured ratios in validation.md

## 5. Verification

- [x] 5.1 Run Web and API lint, type check, and test suites and `openspec validate --all --strict`, and verify all pass
- [x] 5.2 Exercise `/b/[id]` against the local API in Chromium, WebKit, and Firefox (key-assisted click and drag, preview, hint lifecycle, Chat context and revert, stroke/copy/comment unchanged) at desktop, 768px, and narrowest widths in all three themes, and record evidence in validation.md
- [x] 5.3 Run the REVIEW.md local pre-push review and resolve Important findings
- [x] 5.4 Obtain the change requester's hands-on acceptance on the running Web reader and record it in validation.md

## 6. Follow-up: held-key preview style

- [x] 6.1 Restyle the held-key preview as a green tint with a dashed box through `--slax-sentence-preview-*` tokens (light, dark, e-ink), and verify the theme and Selection specs and Web typecheck pass
- [x] 6.2 Obtain the change requester's hands-on acceptance of the new preview on the running Web reader and record it in validation.md
