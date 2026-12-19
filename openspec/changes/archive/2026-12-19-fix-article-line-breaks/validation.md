# Validation

## Requested outcome

- Stroking text in a container that shows line breaks no longer changes its layout. **Verified** in the running local Web reader.
- Hard-wrapped prose renders as flowing text. **Verified** on `paulgraham.com/simply.html`.

## Running environment

Local API (`pnpm api -- dev`) and Web (`pnpm web -- dev` with `DWEB_API_BASE_URL=http://localhost:8787`) from this branch, local test account `linebreak-fix@internal.invalid`. Pages were saved through the local API, so parsing, storage, SSR, client processors, mark creation, and mark restore were real. Headless Chrome at 1,280 px.

| Check | Result |
|---|---|
| `paulgraham.com/simply.html`: 13 paragraphs, 12 contain source newlines | All 13 compute `white-space: normal`; no `oc-preline-flag` markers; text flows at reader width |
| Stroke "When you write in a … seem cool." (the issue's reproduction) | Paragraph 89 px / 3 lines before and after; mark restores after reload |
| Container with `white-space: pre-line` holding plain text, `<a>` and `<em>` with newlines, injected into the live reader page; stroke from "line one" to "em five" | Before and after: 168 px / 6 lines; container, `a`, `em`, and the three `slax-mark` elements all compute `pre-line` |
| `jvns.ca` article with 10 code blocks and lists | `pre` computes `pre-wrap`, `code` `pre`; list items `normal` |
| Stroke across the first five lines of a `jvns.ca` code block | 174 px / 6 lines before and after; `slax-mark` computes `pre`. With the removed rule re-applied in the same page, the same block collapses to 90 px / 3 lines and `slax-mark` computes `normal`, so the defect also affected code blocks in production |

Before the change, the same cascade was measured in a headless Chrome page that reproduces the article rules: inside a `pre-line` container, `slax-mark`, `a`, and `em` computed `normal`, and so did nested `a` and `span` inside `.tweet-content`. The issue records the same measurement in the running app.

Not exercised in the running app, with reasons:

- Tweet and social-post content: capturing `x.com` fails in the local environment (bookmark status `failed`). Covered by the cascade measurement above, which showed nested tweet elements inheriting `pre-line` after the change.
- KaTeX formulas, tables with `nowrap` cells, and newsletter bodies in the feed panel: no local sample was captured. The removed rule already excluded KaTeX subtrees.
- Light, dark, and e-ink themes: the change alters no colors or theme tokens; only `white-space` inheritance changes, which is theme-independent.

## Automated checks

- `pnpm exec vitest run` in `apps/web`: the set of failing test files equals the `origin/dev` baseline run in a separate worktree on the same machine (30 files, all unrelated to article rendering, such as login, podcast player, and newsletter address). The processor-count assertion in `BookmarkArticle.spec.ts` was updated from 19 to 18; `tests/unit/components/Article` passes except the pre-existing podcast failures.
- `pnpm exec eslint` on the changed TypeScript files: 0 errors (existing warnings only).
- `openspec validate --all --strict`: 199 passed, 0 failed.

## Acceptance

The change requester accepted both outcomes hands-on on December 19, 2026 in the local environment above: `paulgraham.com/simply.html` renders as flowing text, and stroking across lines of a `jvns.ca` code block keeps its line breaks. An earlier acceptance plan used only the paulgraham.com stroke, which no longer exercises the mark fix once its paragraphs stop preserving line breaks; the code-block scenario was added for that reason.

## Local review

- **Bugs:** Reviewed every `content-styles` include (article body, tweet content, social posts, feed-panel newsletters) for elements that relied on the universal reset; `pre`, `code`, and list items set their own values. `slax-mark { white-space: inherit }` is kept for the iframe paths. The marker removal does not shift stored mark anchors, confirmed by the mark restoring after reload.
- **Security:** The diff removes CSS and client code only; no data path, dependency, network call, or permission is added.
- **Compliance:** The diff implements `fix-article-line-breaks` as proposed. Mobile's separate copy of the processor in `packages/reader-embed` is unchanged, as the proposal states.
