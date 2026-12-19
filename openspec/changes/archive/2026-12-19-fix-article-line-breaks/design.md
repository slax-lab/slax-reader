# Design

## Context

- `content-styles` (`apps/web/styles/article/_content-mixin.scss`) starts with `*:not(:where(.katex, .katex *)) { white-space: normal }`. `white-space` is inherited, so this rule only has an effect where an ancestor sets a different value; there it overrides inheritance on every descendant. A headless Chrome check reproduced the issue's measurement: inside a `pre-line` paragraph, `slax-mark`, `a`, and `em` all compute `normal`; inside `.tweet-content` (`pre-line`), nested `a` and `span` compute `normal`.
- `slax-mark { white-space: inherit }` in `apps/web/styles/mark.css` loses to that rule on specificity. The same stylesheet is injected into iframe reading paths, where it guards against host-page rules.
- `PreLineProcessor` (client) and `BlankMarkProcessor` (SSR pass) append `<template class="oc-preline-flag">` to every `<p>` with two or more non-empty source lines; `p:has(> .oc-preline-flag)` sets `pre-line`. The processor arrived with the initial frontend import without a recorded rationale. Saved content does not carry source CSS, so the processor cannot know whether the source showed the newlines; sampling shows that it usually did not.

## Goals / Non-Goals

**Goals:** make inheritance carry `white-space` inside article content; stop guessing line preservation from source newlines.

**Non-Goals:** Mobile bridge parity, Extension styles, capture-time recording of source `white-space`, changes to sentence detection.

## Decisions

### Set `white-space` on the content root, not on every descendant

Replace the universal rule with nothing: the content root already inherits `normal` from the page, and containers that need another value (`pre`, `code`, `.tweet-content`) set it explicitly. Descendants then inherit. KaTeX subtrees are already excluded from the rule today, so removing it leaves them unchanged: they keep inheriting, plus the `nowrap` values in KaTeX's own stylesheet.

Alternatives considered:

- Raise the `slax-mark` rule's priority or exclude `slax-mark` from the universal rule. Rejected: it fixes marks only; links, emphasis, and tweet children stay broken, and it adds a second override on top of an override.
- `& { white-space: normal }` on the mixin root. Rejected: in `.tweet-content` the mixin is included inside the element that sets `pre-line`, so a root rule there would reset the tweet container itself.

Keep `slax-mark { white-space: inherit }` because it still guards the iframe paths against host-page rules.

### Remove line preservation for multi-line paragraphs

Delete `PreLineProcessor`, its SSR branch in `BlankMarkProcessor`, the `oc-preline-flag` style, and their tests. Source newlines then collapse as in a browser.

Alternatives considered:

- Keep the processor and detect hard wrapping (similar line lengths, lines ending mid-sentence). Rejected: a guess from text shape, misfires on short verse and on prose with short lines, and still lacks the source CSS that decided the original rendering.
- Record the source's computed `white-space` at capture time. The correct long-term source of truth for CSS-only line breaks, but it changes the parser and Extension capture and has no evidence of need yet. Deferred until a real article shows the loss.

## Risks / Trade-offs

- [Verse or addresses that the source showed only through CSS lose their line breaks] → Accepted; such content has no line-break signal in saved HTML. Revisit with capture-time recording if reported.
- [Elements with non-normal UA defaults, such as `td[nowrap]` and `nobr`, regain them] → This matches the source rendering. Check a table-heavy article during verification.
- [Tweet text nested elements now preserve newlines, including indentation-like whitespace between tags] → `pre-line` collapses spaces but keeps newlines; verify a real tweet with links and a quote tweet.
- [Existing marks anchored after the removed marker] → The marker is the last child of its paragraph and is added at render time, so it precedes no anchored text. Verify existing marks on a multi-line article still restore.

## Migration Plan

No data migration. Rollback is a revert of the style and processor changes.
