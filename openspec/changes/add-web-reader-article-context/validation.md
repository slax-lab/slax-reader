# Validation

## Environment

- Local stack on 2026-12-19: `pnpm api -- dev` (Workers on 8787) and `pnpm web -- dev` on http://localhost:3000 with `DWEB_API_BASE_URL=http://localhost:8787`, branch `feat/web-reader-article-context` based on `origin/dev`.
- Account: a local `@internal.invalid` email-code account. Bookmarks saved through the local API: "Speed reading - Wikipedia" (h2/h3 sections) and "How to Do Great Work" (no section headings).
- Driver: headless Chrome via the DevTools protocol; DOM state read with `Runtime.evaluate` and screenshots captured per state. Screenshots are kept out of the repository.

## Results

| Check | Evidence | Result |
| --- | --- | --- |
| Title hidden at top, shown after scrolling past it (1280px) | `scrollY=0`: title `visibility: hidden`; `scrollY=3000`: `shown`, text "Speed reading - Wikipedia" | Pass |
| Clicking and double-clicking the top-bar title does not scroll | `scrollY` 3000 before and after | Pass |
| Selecting the top-bar title does not scroll | a DOM range selection over the title returns "Speed reading - Wikipedia", `user-select: text`, `scrollY` 3000 before and after; the clipboard write itself was not observable in headless Chrome and was covered by the change requester's hands-on acceptance | Pass |
| Hover does not open the card | `mouseenter`/`mouseover` on the button: no card | Pass |
| Opening the card does not scroll; shows source, title, current section, percentage, table of contents | `moved:false`, current "Effect on comprehension", "32% read", 8 entries | Pass |
| Choosing an entry jumps below the top bar and closes the card | "Further reading" heading top at 64px (header 52px + 12px gap), card closed | Pass |
| Escape closes the card and returns focus to the button | card closed, focus on `.article-info-btn` | Pass |
| Percentage matches Inbox Continue reading | Continue reading card showed "32% read"; opening its link restored `scrollY=3000`; article info card showed "32% read" | Pass |
| Article without headings | card shows source, title, "7% read", progress bar; no table of contents and no current section | Pass |
| Light, dark, e-ink | card rendered with theme tokens in all three; e-ink uses black accent and no shadow | Pass |
| 768px | top-bar title `display: none`; button present | Pass |
| 375px | no title; card spans the width below the top bar; current section and percentage correct | Pass |
| 320px | top bar does not overflow (`scrollWidth <= clientWidth`); button present | Pass |
| Reader layout recreated while the page stays mounted | replaced `.snapshot-content` with a fresh copy in the running app, then opened the card and chose "Further reading": 8 entries listed and the new node's heading landed at 64px | Pass |
| Unit and component tests | `readingProgress.spec.ts` (6), `SnapshotArticleInfo.spec.ts` (5), `useArticleContext.spec.ts` (1, layout removed and recreated with whitespace-normalized headings), `useReadingPosition.spec.ts` and `useReflowAnchor.spec.ts` (30) pass | Pass |
| Typecheck and lint | `vue-tsc --noEmit` and `eslint` on changed files clean | Pass |
| OpenSpec | `openspec validate --all --strict`: 204 passed, 0 failed | Pass |
| Full Web suite | `vitest run`: 30 test files fail on this branch; the same 30 files fail on unchanged `origin/dev` in this environment (compared file by file). No new failures | Pass (pre-existing failures) |

## Declared gaps

- PDF bookmark: the local capture of `https://arxiv.org/pdf/1706.03762` did not produce a bookmark in the local stack, so the PDF viewer path is unverified.
- YouTube or podcast bookmark: YouTube saving is a disabled Labs feature for the test account; not exercised.
- Visitor (non-owner) view and the fork button at 320px: not exercised; needs a second local account and a shared bookmark.
- 30 Web test files (for example `useInboxOnboardingState.spec.ts`, `tests/integration/pages/bookmarks/index.spec.ts`) fail on unchanged `origin/dev` in this local environment as well; unrelated to this change.

## Hands-on acceptance

Accepted on 2026-12-19 by the change requester after hands-on use of the local stack at http://localhost:3000 (`DESIGN.md` section 10.2).

## Package version

No version change: only `apps/web` is affected, and Web releases do not use package-version increments (`docs/release/VERSIONING.md`). CLI, Extension, and Mobile are not affected.