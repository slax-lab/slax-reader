# Tasks

## 1. Text size follows the reader setting

- [x] 1.1 Define the Small/Standard/Large scale factors as `readerTextScale` in `utils/readerTypography.ts`, documented as mirroring `BookmarkArticle.vue`'s CSS rules (left unchanged to avoid touching article rendering), and verify the values match.
- [x] 1.2 Add an effective text size prop to `SnapshotChatPanel.vue`, pass `appearanceAvailable ? appearance.size : 'standard'` from `pages/b/[id].vue` and `pages/s/[id].vue`, and verify with a unit test that the panel root exposes the matching scale.
- [x] 1.3 Scale user messages, quote excerpts, answer body, and answer headings from their current sizes (body on `--slax-fs-meta`) while keeping code, tables, and chrome fixed; verify in `SnapshotChatPanel.spec.ts` and by inspecting computed sizes in the running app at all three sizes.

- [x] 1.4 Update `DESIGN.md` section 5.3 so the reader text-size scale covers Web chat message text, and verify the wording matches the delta spec.

## 2. Block expansion

- [x] 2.1 Wrap non-mermaid `pre` and `table` blocks of completed answers and toggle an Expand control on overflow with a `ResizeObserver`; verify with unit tests for overflowing, fitting, and resized blocks.
- [x] 2.2 Implement `ChatBlockOverlay.vue` (native modal dialog, centered content, Close, Escape, outside click, focus return) and add localized Expand and Close labels in every Web locale; verify with unit tests and the i18n coverage check.
- [x] 2.3 Verify control and overlay visibility and contrast in light, dark, and E-ink themes in the running app, and record screenshots.

## 3. Verification and acceptance

- [x] 3.1 Run Web lint, typecheck, unit tests, and `openspec validate --all --strict`, and record results in `validation.md`.
- [x] 3.2 Exercise `pages/b/[id]` in a running environment: change size with an open and a streaming chat, expand a wide code block and table; record evidence in `validation.md` per `docs/DEFINITION-OF-DONE.md`.
- [x] 3.4 Exercise chat on a PDF bookmark (expected Standard size) in a running environment, and record the result in `validation.md`. The shared snapshot page `pages/s/[id]` is deprecated and no longer offered, so it was dropped from this check.
- [x] 3.3 Obtain the change requester's hands-on acceptance (`DESIGN.md` section 10.2) before opening the pull request.
