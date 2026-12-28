# Web bilingual sentence selection verification

## Scope and setup

The change requester approved the proposal and continuous reading-order drag before implementation. The regression concerns the existing HTML reader gesture, not a new interaction or visual treatment. No prototype was requested.

Ran on macOS on 2026-12-27, using the opt-in `apps/web/tests/fixtures/reader-startup` Nuxt layer on `127.0.0.1:3419` with the documented local-only settings. Open `/reader-fixture?case=bilingual` to load the synthetic owner snapshot **A walk through the old town**. The real Web reader, translation UI, selection menus, mark rendering and Chat composer run against synthetic content, subscription, translation and mark responses. No real account, paid translation, persistent server writes or Chat inference were used.

## Automated checks

- From the repository root, `pnpm --dir apps/web exec vitest run tests/unit/components/Article/Selection tests/unit/components/Article/bookmark-translation-body.spec.ts tests/integration/components/Article/BookmarkArticle.spec.ts tests/unit/composables/bookmark/useBookmarkTranslation.spec.ts`: 197 passed across 10 files. This includes a stationary pointer during translation arrival, retry exclusion, teardown during drag, click guard removal, blur, scroll, hint retirement, links, and an image-separated source selection that becomes unmappable when translation appears.
- `pnpm --dir apps/web run typecheck`: passed. Targeted `pnpm --dir apps/web exec eslint` on the changed Web runtime, tests and fixture scripts passed. `git diff --check` passed. `openspec validate --all --strict`: 226 passed, zero failures.
- `NODE_PATH=node_modules/.pnpm/playwright-core@1.62.1/node_modules node apps/web/tests/fixtures/reader-startup/browser_sentence_selection_check.mjs http://127.0.0.1:3419`: passed on Chromium 151 and WebKit 26.5. Run after starting Nuxt, not concurrently with Vitest or Nuxt preparation.

## Running reader observations

- Before the fix, Chromium on the same fixture showed a preview, selected the expected sentence and opened one menu in Original and after Turn off translation. With translation on, English source, Chinese output and the English target each gave no preview, no selection and zero menus.
- After the fix both engines passed all five states, including selecting only `河水穿过古镇。` on the translated line. Switching on again also worked. Fresh browser contexts using the manual entry link with no network or clipboard interception passed the language sequence.
- Both directions selected the first source paragraph, its translation and only the first sentence of the next source paragraph. Copy matched the native string at the clipboard API boundary (intercepted to avoid changing the system clipboard). The Chat draft matched it exactly. Chromium had two newlines before the next paragraph and WebKit one. Neither action rewrote them.
- The owner menu offered Copy, Highlight, Comment and Chat on eligible source. On an existing highlight it offered Clear instead of Highlight. Translation, mixed text and an unmappable cross-paragraph selection in the English target offered only Copy and Chat. Both saved excerpts and the original marks after closing translation matched the two selected English sentences. An ordinary drag selected only a partial word span. A normal click on a projected highlight opened comments.
- In both engines the preview had a dashed outline in light, dark and e-ink; only e-ink had a transparent fill. Separate pointer checks at 1380, 768 and 375 CSS pixels verified the preview stayed within the viewport, the exact sentence was selected and the menu appeared. Local screenshots (outside the repository) were captured before the synthetic title was shortened. Desktop Chromium and narrow WebKit previews were inspected. No physical touch device or production backend was tested.

## Local review and acceptance

- Bugs: reviewed binding and teardown, detached anchors, delayed toolbar handlers, and range mapping. Reset drag state and menu deduplication across surfaces; reran the affected tests. No remaining Important bug identified.
- Security: reviewed production and opt-in fixture changes. No new dependency, privilege, production endpoint, external content transfer or annotation permission was added. The test layer uses synthetic responses only.
- Compliance: reviewed the implementation, tests and verification evidence against the approved proposal, design, spec and tasks. No outstanding Important findings.
- Hands-on acceptance (2026-12-27): the change requester completed the local Web reader acceptance check and confirmed that the behavior met expectations. No adjustments were requested.
