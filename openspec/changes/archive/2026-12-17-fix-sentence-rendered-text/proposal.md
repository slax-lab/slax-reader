# Find Web reader sentences in the rendered paragraph text

The change requester approved the proposed behavior on December 17, 2026, after the fix was revised during diagnosis, and accepted the implementation hands-on the same day.

## Why

Alt/Option sentence selection cut sentences short on hard-wrapped pages such as `paulgraham.com/simply.html`. Sentence detection fed the raw text nodes to `Intl.Segmenter`. Their source newlines are sentence breaks to the segmenter even where the page renders them as spaces, and `<br>` contributed no text, so lines separated only by `<br><br>` merged into one sentence. The same page renders differently depending on when it was saved: older snapshots keep `<span>` and `<br>`, newer parses produce `<p>` paragraphs that the reader marks as `white-space: pre-line`. Any boundary rule tied to line layout breaks on one of these forms.

## What Changes

- Sentence detection reads a block's text as rendered: collapsible whitespace collapses to one space, hidden elements are skipped, and each character maps back to its DOM position.
- Sentence boundaries come only from punctuation and paragraph breaks. A paragraph break is a nested block boundary or two or more consecutive line breaks. A single line break, whether a `<br>` or a newline that `white-space` preserves, continues the sentence.
- Key-assisted selection and the Chat sentence context both use this text.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-reader-sentence-selection` gains a requirement that defines sentence boundaries independently of line layout.

## Impact

`apps/web/app/components/Article/Selection/sentence.ts` and its unit tests. Stroke, comment, and copy offsets use the mark renderer's own traversal and are unchanged, so stored highlights are unaffected.

## Non-goals

- Changing how `PreLineProcessor` renders hard-wrapped prose, or how marks render inside `pre-line` paragraphs; tracked in issue #868.
- Verse that relies on single `<br>` line breaks without punctuation: such lines now join into one sentence up to the next punctuation, and a drag still selects a single line.
