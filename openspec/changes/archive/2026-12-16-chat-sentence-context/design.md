# Design

## Context

See proposal.md for motivation and specs/web-reader-sentence-selection/spec.md for required behavior.

- `DwebArticleSelection.handleMouseUp` (apps/web) reads the native selection after `mouseup`, builds `QuoteData` from it, and opens the toolbar rendered by the `ArticleSelectionMenus` custom element. The Chat branch passes the quote to `postQuoteDataHandler`. The shared `@slax-reader/selection` package owns the base monitor and is also used by the Extension.
- `QuoteData.data` is a list of `{ type, content }`. `apps/web/app/utils/chatbot.ts` sends it as `quote` on the chat request. `AigcService.chatRawContentText` turns each quote item into an unlabeled user message placed before the labeled user query from `buildChatUserMessage`. The model therefore cannot distinguish a quoted selection from surrounding context today.

## Goals / Non-Goals

**Goals:**

- Keep all new selection behavior inside the Web layer so the shared selection package and the Extension are untouched.
- Keep the API change additive so older clients produce identical model input.

**Non-Goals:**

- Server-side sentence detection, persistence of hint state across devices, and a configurable modifier key.

## Decisions

### Sentence boundaries come from `Intl.Segmenter`

Use the browser's built-in `Intl.Segmenter` with sentence granularity over each block element's text, and word granularity for the hint's more-than-one-word check. It is Baseline widely available since April 2024, handles mixed Chinese and English and trailing closing quotes, and is already used in the Web and Extension code. Hand-written punctuation rules were rejected because they miss quotes and locale rules. Trailing whitespace is trimmed from each sentence end.

### A Web-only sentence helper plus listeners in the Dweb selection class

Add a pure helper module beside `DwebArticleSelection` for sentence lookup at an offset, sentence range at a point, and context extraction for a range. The package has no sentence or word logic to reuse. Text-node traversal reuses the package's `MarkRenderer.getAllTextNodes`, which `DwebArticleSelection` already uses for mark offsets, so sentence offsets skip the same unsupported elements as marks. `DwebArticleSelection` adds `mousedown`/`mousemove`/`keydown`/`keyup`/`blur` listeners on the monitored article root for key-assisted selection and preview, and reuses its existing menu flow to open the toolbar. Placing this in the shared package was rejected because the Extension is out of scope and would inherit behavior without acceptance.

### Context travels as one optional field per request

`QuoteData` gains optional `context: { before: string; after: string }` in both existing declarations: the package's `types` (used by `DwebArticleSelection`) and the Web Chat `type.ts`. The package change is an optional type field only, so the Extension compiles and behaves unchanged. The Chat quote renders `before`, the emphasized selection, and `after`. The chat request adds optional `quote_context: string` holding the full context sentence text. `AigcService` keeps the existing quote messages and, when `quote_context` is present and the quote has text, wraps them in labeled text stating that the quoted text is the user's selection and the provided sentence is its context, then appends the context. Prompt wording lives in `apps/api/src/const/prompt.ts` beside `buildChatUserMessage`. Client-side prompt assembly was rejected because prompt ownership is server-side today and the Extension would need its own copy. A per-item context was rejected because a quote is one selection.

### Hint state is one localStorage integer

Store a single display count. Each display increments it; a key-assisted selection or dismissal sets it to the limit of three. Missing or unreadable storage is treated as zero and write failures are ignored, so the hint never blocks the toolbar. The hint is a sibling element positioned under the toolbar inside the menus custom element, using existing semantic tokens for the accent background, border, and label text, with an e-ink variant.

### Platform key detection

Use `event.altKey` on all platforms. Label the key Option when `navigator.userAgentData.platform` or `navigator.platform` indicates macOS, otherwise Alt.

## Risks / Trade-offs

- [Abbreviations such as "e.g." may split sentences] → Accept the browser segmentation; the revert action recovers the selection alone.
- [Alt-drag is captured by some Linux desktop environments] → Accept; documented in the proposal; ordinary drag remains available.
- [Alt-click on a link inside article text may trigger the browser's link behavior] → Call `preventDefault` on key-assisted `mousedown` inside article text and verify in Chromium, WebKit, and Firefox.
- [Hint state is per browser] → Accept; the hint is a teaching aid and repeats at most three times per browser.
- [Article content renders marks (`slax-mark`) inside sentences] → Compute offsets over the block's text nodes so existing highlights do not change boundaries; cover with a test.

## Migration Plan

Deploy API before or with Web. Older Web, Extension, and Mobile clients omit `quote_context` and are unaffected. Rollback of Web alone is safe; rollback of API alone makes new Web clients lose context labeling but still answer.
