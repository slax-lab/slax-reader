# Tasks

## 1. Styles

- [x] 1.1 Remove the universal `white-space: normal` rule from `content-styles` and verify in a running Web reader that a mark, link, and emphasis inside a line-preserving container compute the container's `white-space`.
- [x] 1.2 Verify `pre` and `code` blocks, KaTeX formulas, lists, tables, tweet content, social posts, and a newsletter body in the feed panel render as before, except for the intended line-break changes, with before/after screenshots.

## 2. Paragraph line preservation

- [x] 2.1 Remove `PreLineProcessor`, its registration, its export, the SSR branch in `BlankMarkProcessor`, and the `p:has(> .oc-preline-flag)` style; update or delete their unit and integration tests and verify `pnpm exec vitest run` in `apps/web` passes.
- [x] 2.2 Verify in the running reader with SSR and client navigation that `paulgraham.com/simply.html` and a hard-wrapped Markdown blog render as flowing text, and that `<br>` line breaks remain.

## 3. Integration

- [x] 3.1 Stroke a sentence that spans a `<br>` line break and one inside tweet text, and verify the layout does not change; reload and verify existing marks restore on a previously multi-line article.
- [x] 3.2 Check light, dark, and e-ink themes on one affected article, run eslint on changed files and `openspec validate --all --strict`, and record results in `validation.md`.
- [ ] 3.3 Obtain the change requester's hands-on acceptance in the local environment before opening the pull request.