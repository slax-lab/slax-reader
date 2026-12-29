# Design

## Context

`BookmarkArticle.vue` keeps the original body mounted for annotations and shows a separate bilingual body. `DwebArticleSelection` listens for pointer movement and presses on the original body only. Its sentence lookup also rejects points outside the original text root. Window key events still arrive. Selecting the source language does not change which body is active.

`TranslationSelectionMenu.client.vue` already consumes browser selections in the bilingual container. `BookmarkTranslationBody.vue` maps eligible source ranges to the original and projects existing marks. Those two responsibilities must remain independent of the gesture.

## Goals / Non-Goals

**Goals:** Keep a single active gesture handler per reader. Use the same rendered-text segmentation and preview on both surfaces. Preserve the existing owner of each menu and its permissions.

**Non-Goals:** No second annotation engine, sentence alignment between languages, disjoint ranges, new onboarding UI or changes to the shared selection package.

## Decisions

### Share only the sentence gesture

Extract the Web-specific gesture state and preview from `DwebArticleSelection` into a reusable controller. Give it a visible event target, a live prose root, the preview positioning container, and the existing rendered text-node traversal. Use the existing helpers in `sentence.ts`. Leave the original monitor, mark storage, quote context and ordinary selection flow bound to the original. Switching the entire monitor to translated nodes would let temporary content become an annotation source. Duplicating the gesture would create two sets of drag and preview behavior.

### Follow the active surface, not the requested language

Use the reader’s visibility state and mounted refs to activate the controller after the visible body is ready. Switch on mode, target replacement and teardown, including same-language targets. Clear the previous preview, cursor, pointer and drag state, document guards and listeners before rebinding. Do not bind a second active set of window listeners. On blur or key release clear the preview; on a valid press retain existing link-click suppression and mark-click precedence. Keep ordinary clicks, touch selection and controls outside the gesture.

Resolve positions against current rendered text, not cached translation nodes. Use source and output line boundaries for single-sentence lookup; exclude loading and retry controls. Refresh or clear the hover after translation updates and layout shifts, coalescing work while the key is held. Cancel a drag if its anchor is detached or its surface changes rather than selecting another body.

### Deliver a continuous browser selection to the existing toolbar

Use `unionRange` on the anchor and current sentences in either direction. Do not filter by language. Publish only the resulting browser selection. In bilingual mode let the existing pointer-release and selection-change path show the menu, not the original menu or an additional manual popup. Preserve the existing browser hint retirement on a successful assisted selection.

Keep `resolveSourceRange` and `describeTranslationSelection` authoritative for annotations. Never infer eligibility from the language or just the endpoints. A range spanning output between two source runs is mixed. For Copy and Chat keep the bilingual selection serialization, including visible line breaks.

## Risks / Trade-offs

- A drag between English paragraphs includes intervening Chinese text → preserve visible order and test the exact text both ways. Annotation actions remain unavailable for mixed ranges.
- Delayed paragraph updates can move the text under a preview → recheck live hit testing after a layout change and verify the next gesture on newly arrived text.
- A stale listener or deferred menu callback can act on the previous body → dispose with the active surface and test repeated language and visibility changes, including during a gesture.
- A projected mark or link may capture a click → suppress only the click following a successful assisted press and check ordinary clicks independently.

## Migration Plan

Ship with the Web client. No data migration or server coordination is needed. Reverting the Web change restores the prior gesture behavior without rewriting annotations.
