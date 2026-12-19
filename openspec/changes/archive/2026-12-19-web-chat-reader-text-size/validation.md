# Validation

## Requested outcomes

- Chat message text in the Web snapshot chat panel follows the reader text size: **verified** (hands-on, `pages/b/[id]`).
- Overflowing chat code blocks and tables can be expanded in a centered overlay: **verified** (hands-on, after the overflow-detection fix below).
- Standard chat sizes stay on the existing type scale (14px `meta`): **verified** by computed CSS and hands-on comparison at Standard.

## Automated checks

- `pnpm exec vitest run tests/unit/components/Chat` (apps/web): 144 passed, including new `SnapshotChatPanel.spec.ts` group K (text-size scale, block wrapping, streaming and mermaid exclusion, overflow toggling including the inner `code.hljs` scroller, overlay open and focus return) and `ChatBlockOverlay.spec.ts` (modal open, Close, backdrop, Escape-driven close).
- `vue-tsc --noEmit -p .nuxt/tsconfig.app.json` (apps/web): exit 0, no errors.
- `eslint` on the changed Web files and Chat tests: 0 errors (existing `any` warnings in the spec file only).
- `openspec validate --all --strict`: 204 passed, 0 failed.
- i18n: the new keys exist in both Web locales (`en.json`, `zh.json`). The repository has no standalone i18n coverage command; this is a declared gap for task 2.2's coverage wording.
- Local pre-push review (`REVIEW.md`, Bugs, Security, Compliance): no Important findings. Two Nits were fixed: existing Expand labels now refresh on UI locale change (test K4c), and the `chat_block_overlay` locale group now sits next to `snapshot_chat` instead of at the end of `component`.
- Full `vitest run` (apps/web) in this worktree: 492 failures in suites unrelated to this diff (auth cold start, PowerSync, onboarding, login views). The worktree run had no Web environment variables (`PUBLIC_BASE_URL` and others undefined). Not re-run against an unmodified baseline; declared gap.

- PR review round 1: the Important Compliance finding (h3-h5 headings equal to body text contradicted the delta spec) was resolved by narrowing the requirement to the implemented behavior: headings scale by the same factor and keep their existing size relationship (h3-h5 stay at body size, bold). Nits: decoration and measurement now skip streaming updates; task 3.2 was split so the unverified `/s/[id]` and PDF checks stay open as task 3.4. Re-ran `vitest run tests/unit/components/Chat` (144 passed) and `openspec validate web-chat-reader-text-size --strict` (valid).
- PR review round 2 (no Important findings): fixed the Nit where an answer finalized just before a related-question buffer was left undecorated; decoration now runs when the message list grows or the text size changes (test K3b; 145 Chat tests passed). Remaining Nits answered on the PR: the panel-resize path is covered by hands-on resizing only (jsdom lacks `ResizeObserver`); chat scroll position during a text-size change relies on native scroll anchoring and was not separately recorded; intrinsic width changes without a container resize (late images in a table) are not re-measured.

## Running environment

Local stack from this worktree: `pnpm api -- dev` (local Workers on 8787, local PostgreSQL and PowerSync containers) and `pnpm web -- dev` on http://localhost:3000 with `DWEB_API_BASE_URL=http://localhost:8787` set in the process environment. Local configuration files were symlinked from the main checkout without being read.

Real dependencies: local API, local PostgreSQL, the configured AI chat provider (Gemini 3 Flash Preview), article capture. Substituted: sign-in used the reserved `internal.invalid` email-code path (code read from the local API log); the Pro entitlement for the test account was granted by inserting a local `system` subscription row; Google sign-in was unavailable and not used.

Hands-on acceptance by the change requester (`DESIGN.md` section 10.2) on `/b/<id>` with a captured article:

- Switching Small, Standard, and Large changed user messages, quoted excerpts, and assistant answers together with the article, without a reload; code blocks, tables, and chat controls kept their size.
- First pass found no Expand control on a wide highlighted code block. Cause: highlighted code scrolls on the inner `code.hljs` element (`styles/code-highlight.css`), while detection only measured the `pre`. Fixed by measuring the `pre` and its direct `code` child; covered by test K4b. Re-test: the control appears and the overlay interaction behaves as specified.
- While capturing PR screenshots, the expansion dialog rendered at the top-left of the viewport because the global reset zeroes dialog margins. Fixed by restoring `margin: auto` on the dialog; re-checked in the running app (dialog centered).
- The composer's quote and typed text do not scale. This matches the spec (chat input keeps its size); the change requester accepted it as is.
- Light, dark, and E-ink themes were checked by the change requester during acceptance.
- PR key visuals (light theme, Large) were captured from the running app.

## Post-merge verification

- PDF bookmark (`https://arxiv.org/pdf/1706.03762`, saved to the local test account after enabling the PDF Lab): the More menu offers no Reading appearance control, and a quoted chat question rendered the quote, user message, and answer at the Standard size while the saved preference was Large. Hands-on check by the change requester on 2026-12-19, dark theme.
- Shared snapshot page `pages/s/[id]`: deprecated and no longer offered to readers; not verified and out of scope.

## Not verified

- Mermaid diagrams next to the new Expand control: covered by unit test K3 only.
- Narrow Web layout widths.
