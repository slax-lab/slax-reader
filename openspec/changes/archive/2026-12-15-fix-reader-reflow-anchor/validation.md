# Validation

## Automated checks

- `pnpm exec vitest run tests/unit/composables/useReflowAnchor.spec.ts tests/unit/composables/useReadingPosition.spec.ts` in `apps/web`: 28 passed. The new spec covers per-frame hold, height-only changes, the top of the article, sub-pixel rounding of the anchor's own writes, yielding to a foreign scroll during a width change, never writing while another writer keeps moving the page, refresh between changes, the settle interval, and that a PDF (no prose element) is not observed.
- `vue-tsc --noEmit -p .nuxt/tsconfig.app.json`: passed. `eslint` on the changed files: passed.
- Full `vitest run`: 492 failed / 3165 passed, identical with the change stashed. The failures come from the missing local environment configuration, not from this change; failing suites include `tests/integration/auth/expiredSessionColdStart.spec.ts`, `tests/integration/pages/bookmarks/index.spec.ts`, and the login modal suites.
- `node --check apps/web/tests/fixtures/article-loading/reflow-anchor-browser-harness.mjs`: passed.

## Browser harness

Run `node apps/web/tests/fixtures/article-loading/reflow-anchor-browser-harness.mjs` and drive `window.fixture` with Playwright (Chromium and WebKit, 1200×800). The fixture compiles the real `SnapshotDetailLayout.vue`, `BookmarkArticle.vue`, theme and global styles and mounts the real `useReflowAnchor`. The reading-line probe is sampled after each rendered frame. `?off` runs the same page without the anchor.

| Case | Without anchor (Chromium) | With anchor, max per frame (Chromium / WebKit) |
| --- | --- | --- |
| Open panel | 503 px | 1 / 1 px |
| Close panel | 503 px | 0 / 1 px |
| Drag panel 440→640 px | 3137 px | 1 / 1 px |
| Window 1200→1400, panel open | 30 px | 0 / 0 px |
| Window 1000→800, no panel | 0 px | 0 / 0 px |
| Wide layout, panel opens without rewrap | scroll unchanged | scroll unchanged |
| At top, open panel | stays at 0 | stays at 0 |
| `scrollIntoView` (auto) mid-transition | target drifts 480 px | target held at the jump position (−53 / −52 px, its position right after the jump) |
| `scrollIntoView` (smooth) mid-transition | lands 480 px off | same as without anchor: not cancelled; the browser's own target was computed before the reflow |
| Wheel 600 px mid-transition | — | page follows the wheel (char moved 630 px) |

Two defects were found and fixed with this harness: sub-pixel width steps at the end of a transition were treated as height-only changes (drag left 30–59 px), and native scroll anchoring adjusted the page during a window resize, which read as a foreign scroll (30 px in Chromium).

## Production pages (substituted integration)

A local authenticated Nuxt session was not available. The bundled composable was injected into production `r.slax.com` pages as a visitor and mounted on the real `.bookmark-detail .html-text`, with the production panel, drag handle and window resizes. This exercises the real DOM and CSS but not the deployed wiring in `BookmarkArticle.vue`, which the unit test and the hands-on acceptance cover.

Article `b/e93bb3bd-ef9d-444a-b4be-c370e10e8653`, reading line in “What employers can do”, sampled after each frame:

| Case | Before (Chromium / WebKit) | After, max per frame (Chromium / WebKit) |
| --- | --- | --- |
| Open panel | 254 / 284 px | 0 / 1 px |
| Close panel | 284 / 313 px | 0 / 1 px |
| Drag panel 200 px wider | 1039 / 1039 px | 0 / 1 px |
| Window 1200→1400, panel open | 1084 / 1114 px | 0 / 1 px |
| Window 1000→800, panel closed | 86 / 144 px | 0 / 1 px |
| Reader text size change | 35–53 px | unchanged (35–53 px), out of scope |
| Jump to a heading 60 ms after opening the panel | heading drifts 1073 / 1263 px | heading held within 1 px (separate trace, with and without prior window resizes) |

PDF bookmark `b/322c1d12-f74d-439d-8e1a-3770531cdf39`: the composable is not mounted for PDFs (no prose element); PDF behavior is unchanged from the baseline in the proposal.

## Local running app

`pnpm api -- dev` and `pnpm web -- dev` from this branch, with the Web pointed at the local API (`DWEB_API_BASE_URL=http://localhost:8787` as a process variable). A local test account (`reader-test@internal.invalid`, email-code login) owns a bookmark seeded through `POST /v1/bookmark/add` with the body of the production article above. On `/b/8eabbd48-6e1e-4f83-818a-8bfbaa910f07`, reading line in “What employers can do”, sampled after each frame:

| Case | Chromium (final / max) | WebKit (final / max) |
| --- | --- | --- |
| Open Comment panel | 0 / 0 px | 0 / 1 px |
| Close panel | 0 / 0 px | 0 / 0 px |

This exercises the deployed wiring in `BookmarkArticle.vue`.

## Gaps

- Saved reading position with the panel opening automatically, and a `?highlight=` link, were not exercised in a running app; task 3.3 was closed as an accepted gap by the change requester on 2026-12-15. The rule they rely on (yield to any foreign scroll) is covered by the unit tests and the mid-transition jump cases above.
- A smooth jump that overlaps the width change stops where the browser computed its target before the reflow (480 px from the passage in the harness, the same as without the anchor). The spec only requires that it is not interrupted.
- Firefox was not tested.
## Hands-on acceptance

- Who: Alex Lee, the change requester.
- When: 2026-12-14.
- Where: the local running app above (local API and Web from this branch, test account, seeded article).
- What: the provided checklist on the seeded article: opening and closing the Analysis, Chat and Comment panels, dragging the panel edge, resizing the window, and clicking a highlight to open the Comment panel. Reported as passing.
- Adjustments: none requested.
