# Design

## Context

`pages/b/[id].vue` and `pages/s/[id].vue` own the reader appearance through `useReaderAppearance()` and already pass `appearanceAvailable ? appearance : undefined` to the article. `SnapshotChatPanel.vue` renders chat with fixed sizes: user message 14px / line-height 1.6, quote excerpt 12px, assistant answer 14px / 1.75, answer headings 16/15/14px, code blocks 13px, tables 13px. Code blocks and tables already scroll horizontally in place. Mermaid diagrams already open `MermaidDiagramOverlay`.

## Goals / Non-Goals

**Goals:** scale chat message text with one CSS variable; add per-block expansion that is accessible and theme-correct.

**Non-Goals:** extension chat (`components/Chat/BubbleMessage.vue`), Mobile, zoom or pan inside the code/table overlay, wrapping code lines, a resizable panel.

## Decisions

- **Scale through a CSS variable on the panel root.** The host passes the effective size (`appearanceAvailable ? appearance.size : 'standard'`) as a prop; the panel maps it to `--chat-text-scale` (0.875 / 1 / 1.125) and message rules use `calc(<base> * var(--chat-text-scale))`. Bases are the current sizes, expressed through type-scale tokens where one exists: user message and answer body `--slax-fs-meta` (14px), quote excerpt `--slax-fs-tag` (12px), headings unchanged at 16/15/14px; line-height ratios stay as they are. A 15px base was rejected because 15px is not a step of the semantic type scale (`DESIGN.md` section 5.3). Scaled values (for example 15.75px at Large) are token-times-factor results, the same pattern the article prose already uses. Alternative considered: reuse the article's `data-reader-size` selector block; rejected because the article rule targets generic elements (`div, p, li`) and would also hit chat chrome. Code and table rules keep fixed px values.
- **Scale map.** The chat reads `readerTextScale` from `utils/readerTypography.ts`. `BookmarkArticle.vue` keeps its own CSS rules with the same factors, documented next to the constant; rewriting the article rules was rejected to keep article rendering untouched by this change.
- **Expand control placement.** Rendered after markdown hydration as a wrapper around each `pre` and `table` that is not a mermaid placeholder. The control sits at the block's top-right corner in an inverted style (text color as background, background color as text), which the demo showed stays visible on dark code backgrounds. Over tables it can cover part of the top-right header cell; accepted because the control only appears on overflowing tables, whose last column is already scrolled out of view.
- **Overflow detection.** A `ResizeObserver` on the message list toggles the control by comparing `scrollWidth` and `clientWidth`; detection runs only for completed answers to avoid churn during streaming.
- **Overlay.** A new `ChatBlockOverlay.vue` using native `<dialog>` with `showModal()` for focus trapping, Escape handling, and top-layer stacking; it clones the block node, centers it with `width: fit-content; max-width: 100%; margin-inline: auto`, and restores focus on close. Alternative considered: extend `MermaidDiagramOverlay`; rejected because its zoom/pan and fixed light backdrop do not fit text content.

## Risks / Trade-offs

- [At Standard, chat text stays 2px smaller than article prose, so the Standard-size gap noted during discussion remains] → accepted to keep the type scale intact; readers who want larger chat text choose Large.
- [Cloned HTML in the overlay duplicates `v-html` content] → content is the same sanitized markup already rendered in the panel; no new markup source.
- [E-ink forbids transitions] → the overlay uses no animation; global E-ink rules already disable them.
