# Lighten asking Chat about a sentence in the Web reader

**Approved on December 15, 2026.** The change requester approved the proposed scope and behavior.

## Why

Asking Chat about one sentence on `/b/[id]` requires dragging a character-precise selection from the first character to the closing punctuation, because the floating toolbar sends exactly the selected range as the quote. A small question costs a precise pointer operation, and a partial selection gives Chat a fragment without its surrounding sentence.

## What Changes

- **Product behavior change.** When the reader sends a text selection to Chat, the quote carries the full sentence or sentences that contain the selection as context. The Chat quote shows that sentence, at most two lines, with the selected part marked by a tint. The article selection itself is unchanged, so stroke, copy, and comment behave as today.
- The chat request carries the selected text and its sentence context as separate, optional data. The server labels them for the model so the answer addresses the selected text, using the sentence as context. Requests without context behave as today.
- **New interaction.** Holding the platform's Alt key (Option on macOS) and clicking inside article text selects the whole sentence under the pointer, including its closing punctuation, and opens the floating toolbar. Holding the key and dragging grows the selection one whole sentence at a time, in either direction and across paragraphs.
- While the key is held without a drag, the sentence under the pointer is previewed with a light background and the pointer changes.
- The Chat composer no longer shows line-break shortcut text: the input placeholder becomes a short question prompt, and the hint beside the send button is removed. Keyboard behavior is unchanged.
- **New hint.** After an ordinary drag selection that covers more than one word, a visually distinct hint below the toolbar teaches the key: click selects a sentence, drag selects several. The hint stops after three displays, after the first key-assisted selection, or when dismissed.

## Capabilities

### New Capabilities

- `web-reader-sentence-selection` — Sentence-level selection on the Web reader and sentence context for Chat quotes.

### Modified Capabilities

None.

## Impact

- Web: the article selection layer under `apps/web/app/components/Article/Selection/` (Dweb selection class, toolbar menus custom element, modal), the Chat quote type and its presentation in the reader's Chat side panel (`SnapshotChatPanel.vue`), the chat request builder in `apps/web/app/utils/chatbot.ts`, and `en`/`zh` locale strings.
- API: an optional quote-context field on the `/v1/aigc` chat completions request and labeled prompt assembly in the AIGC domain. The field is additive; existing Web, Extension, and Mobile clients keep their current behavior.
- Out of scope: the Extension, Mobile, PDF reader, touch input, and clause-level (comma or semicolon) selection.
- Known limit: some Linux desktop environments bind Alt-drag to window moving, so the key-assisted selection can be unavailable there. GNOME and KDE Plasma defaults use Super/Meta and are unaffected. No alternative key is added.

## Demo approval

On December 15, 2026, the change requester, acting as product owner, approved the interactive requirements-discovery demo and authorized implementation of the requirements in this change. The demo was a standalone page with a sample article, the floating toolbar, and a Chat side panel. It covered entry by drag and by key-assisted click and drag, the Chat quote with and without sentence context, the revert-to-selection action, the sent-message preview, the hint and its dismissal, light, dark, and e-ink themes, and desktop and below-768px layouts. The demo did not cover existing highlights, image selections, or the real article renderer.

Feedback that changed the requirements:

- The visible article selection stays as the reader made it; the full sentence appears in the Chat quote instead of snapping the article selection. Automatic boundary snapping was dropped.
- The model must be told which text was selected, so selection and sentence context are sent separately and labeled, rather than replacing the quote with the sentence.
- Key-assisted selection was extended from a single sentence (click) to several sentences (drag).
- The hint first appeared only for drags that already matched a whole sentence. It now appears for any drag covering more than one word, because the effort happens during an imprecise drag, which the first rule excluded.
- The hint was first styled like body text and was hard to notice. It now uses an accent-tinted background, accent border, light shadow, a pointer toward the toolbar, and a short label, with a border-only variant in e-ink.

Hands-on feedback after implementation, on the running Web reader:

- The hint's pointer arrow aimed at the Copy button and read as an instruction to press it, so the arrow was removed.
- The composer quote was too busy. The explanatory line and the revert-to-selection action were removed; the selection is marked by a tint instead of bold and underline, and the quote is limited to two lines. The model still receives the selection and the sentence as separately labeled data.
- The held-key preview used an accent tint with a thick accent underline. It was loud and looked like the comment underline. After trying tints, outlines, and hues in an interactive demo, the change requester chose a green tint with a dashed box (stronger in dark so the tint stays visible) and a black dashed box without tint in e-ink.
- The composer repeated the same placeholder text in the input and beside the send button, and the change requester found the shortcut text inelegant. The input now shows a short question prompt and the shortcut text is removed, because Enter to send and Shift+Enter for a new line already match common chat conventions. This pre-existing text is changed here at the change requester's request.

Conditions: the hint label color must meet contrast requirements using existing semantic tokens. Demo approval authorizes implementation only; post-implementation hands-on acceptance remains required.
