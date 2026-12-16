# Validation

## Hint contrast (task 4.3)

Computed with WCAG 2.x relative luminance from `theme.tokens.css` values. Hint background is `color-mix(accent 10%, surface-solid)`; label is `color-mix(accent 80%, text)`; body text is `--slax-text`.

| Theme | Label | Body text |
|---|---|---|
| Light | 5.37:1 | 15.12:1 |
| Dark | 5.62:1 | 11.66:1 |
| E-ink | 16.75:1 | 16.75:1 |

Pure accent label measured 4.08:1 in light, below the 4.5:1 small-text threshold, so the label uses the mixed color.

## Automated checks

- Web Vitest full suite: 299 files passed, 1 skipped; 3687 tests passed, 3 skipped. Run with `NODE_OPTIONS=--no-experimental-webstorage` because Node 26's built-in `localStorage` global shadows the test DOM storage and fails 30 unrelated files otherwise.
- Web `pnpm typecheck`: passed.
- API: `test/domain/aigcPrompt.test.ts`, `test/domain/aigcChatStream.test.ts`, `test/flow/bookmarkUid/8-aigcController.uid.test.ts`, `test/const/prompt.test.ts`, `test/handler/http/aigcChatStream.test.ts`: 51 passed. `test/script/layerArchitecture.test.ts`: 45 passed. API `typecheck`: passed. Prisma clients were generated with placeholder datasource URLs; generation does not connect to a database.
- `@slax-reader/selection` typecheck and Extension `vue-tsc --noEmit`: passed after adding the optional `QuoteData.context` field.
- ESLint on changed Web files: no new rule violations; `simple-import-sort/imports` errors reported on these files also occur on untouched files and on the `origin/dev` versions.
## Local pre-push review (task 5.3)

An independent reviewer ran the REVIEW.md Bugs, Security, and Compliance passes on the uncommitted diff.

- Important (Bugs), fixed: Alt/Option + click on link text would trigger the browser's download-link behavior. A one-shot capture `click` guard now cancels the click that follows a key-assisted press; covered by a Vitest case.
- Nits fixed: the preview layer is removed on `closeMonitor`; a stale pointer is cleared on `mouseleave`; `quote_context` is computed once and joins text items with `\n`, matching the server.
- Nit accepted: the hint budget is spent before `showMenus`, which can return early when a comment panel is open. `handleMouseUp` already returns before that point when a panel exists, so the case is rare.
- Security and Compliance: no Important findings.

## Hands-on feedback

- Key-assisted drag across sentences: confirmed working by the change requester on the local stack.
- Defect found: the Chat composer on `/b/[id]` showed only the selected word. The reader page renders Chat with `SnapshotChatPanel.vue`, not `ChatBot.vue`, so the context rendering was added there (composer quote, revert action, sent-message quote) with a component test. Earlier edits to the unused `ChatBot.vue`/`BubbleMessage.vue` were reverted.

- Follow-up feedback applied: hint arrow removed; composer quote simplified (no note line or revert action, tinted selection, two-line clamp); composer placeholder is a question prompt and the shortcut hint is removed. Chat, Selection, and chatbot specs: 266 passed; Web typecheck passed.

- Preview restyled after the pull request opened: green tint plus dashed box via new `--slax-sentence-preview-*` tokens in `fork.tokens.css` (light 8%/50%, dark lighter green 16%/60%, e-ink dashed box only). Theme and Selection specs: 131 passed; Web typecheck passed.

## Running environment (task 5.2)

- Local stack started from this worktree: `pnpm api -- setup` (PostgreSQL and PowerSync healthy), `pnpm api -- dev` on 8787, and `pnpm web -- dev` on 3000 with `DWEB_API_BASE_URL=http://localhost:8787` so Chat reaches the changed API. The default local Web profile targets the production API on purpose; this change needs the local API.
- Exercised on `/b/[id]` with a local account granted Pro in the local database, in Chrome on macOS by the change requester: key-assisted click and multi-sentence drag, held-key preview, Chat quote with sentence context, simplified composer, hint lifecycle, and stroke/copy/comment.
- Declared gap: WebKit and Firefox, the 768px and narrowest widths, and dark and e-ink themes on the real page were not separately exercised by the agent; hint contrast for all three themes is computed above.

## Hands-on acceptance (task 5.4)

On December 15, 2026, the change requester exercised the change on the running local Web reader and confirmed that it behaves as expected.

## Follow-up acceptance (task 6.2)

The first pull request (#845) merged before this restyle, so the follow-up ships in a separate pull request under the same change-id; the change is not archived yet, and both pull requests are archived together.

On December 16, 2026, the change requester chose the style in the interactive demo, then checked the green tint plus dashed box on the running local Web reader in light, dark, and e-ink and confirmed it.

Follow-up checks in this worktree: theme, Selection, and Chat specs 263 passed; Web typecheck passed; `openspec validate --all --strict` passed. Local pre-push review of the follow-up diff (two style tokens and the preview's inline style; no logic change): no Important findings.
