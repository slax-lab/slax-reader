# Proposal

## Why

On the Web reader, the Reading appearance text size changes article prose only. Chat messages in the side panel stay at a fixed 14px, so after choosing Large (18px prose) the long, paragraph-heavy chat answers read noticeably harder than the article beside them. Chat answers are reading content, and the change requester treats the text size setting as a reading-comfort preference for content, not for application chrome.

## What Changes

- Chat message text in the Web snapshot chat panel (user messages, their quoted excerpts, and assistant answer prose) follows the reader text size: Small, Standard, and Large scale it by the same factors as article prose (0.875, 1, 1.125).
- Standard keeps the current chat message size, the `meta` step (14px) of the Web type scale, so readers who never changed the setting see no difference. Small and Large render 12.25px and 15.75px. A 15px base was considered and rejected because it is not a step of the semantic type scale (`DESIGN.md` section 5.3).
- Code blocks and tables inside chat answers keep a fixed size and do not scale with the setting.
- When a chat code block or table is wider than the panel, an Expand control appears; it opens the block in a centered overlay that can be dismissed. Mermaid diagrams keep their existing full-view overlay.
- `DESIGN.md` section 5.3 extends the reader text-size scale from article prose to Web chat message text.
- Chat chrome (empty state, related-question suggestions, tips, link and bookmark cards, input, buttons) keeps its current presentation.

### Requirements-discovery demo

The change requester accepted the optional requirements-discovery demo (`DESIGN.md` section 10.1) and reviewed a clickable standalone demo covering light, dark, and E-ink themes, all three sizes, and three alternatives: current behavior, prose-follows-size, and prose-follows-size with per-block expansion. Feedback folded into these requirements:

- User messages must scale together with assistant answers.
- Expanded code blocks and tables must be horizontally centered in the overlay.
- The Expand control must stay clearly visible on dark code-block and table backgrounds; the demo moved it to an inverted high-contrast style.

The change requester approved the demo experience and chose per-block expansion. The demo's 15px base option was later dropped in favor of the existing 14px `meta` size to stay on the type scale.

## Capabilities

### New Capabilities

- `web-chat-block-expansion`: overflowing code blocks and tables in Web chat answers can be opened in a centered overlay.

### Modified Capabilities

- `reader-appearance-preferences`: the Web text size additionally applies to chat message text in the snapshot chat panel, while chat code blocks, tables, and chrome keep their own presentation.

## Impact

- Web only: `apps/web` snapshot chat panel (`components/Snapshot/SnapshotChatPanel.vue`) and its hosts `pages/b/[id].vue` and `pages/s/[id].vue`, which already own the reader appearance state. A new overlay component and localized labels for Expand and Close.
- The browser extension chat and the Mobile apps are unaffected.
- No API, data model, or stored preference changes; the existing local size preference is reused.
