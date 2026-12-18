# Design

## Context

`useReflowAnchor.ts` passes `div:not(:has(div, p, ul, ol, table, figure))` to `querySelectorAll` on every scroll through its block-anchor fallback. Browsers that lack `:has()` reject the whole selector with `SyntaxError` before filtering. The same selector is duplicated in the Web font-size watcher and the Mobile embedded host. `CSS.supports` would only hide the failure, not restore the behavior.

## Goals / Non-Goals

**Goals:** Keep the existing anchoring semantics and remove the dependency on selector support. Reuse one helper where Web code shares a module; update the self-contained Mobile host through its existing generator.

**Non-Goals:** No syntax/selector refactor elsewhere, no new dependency, queue, table, API, browser detection, or change to visible behavior in supported browsers. The separately caught `span.processor.ts` selector is out of scope.

## Decisions

- Define `selectProseBlocks(prose, includeMedia)` in `useReflowAnchor.ts`, the existing owner of anchor block selection. Query plain block tags and leaf `div`s, then keep divs with no descendant `div, p, ul, ol, table, figure`. Use it from `captureProseAnchor` and from the font-size watcher in `BookmarkArticle.vue`, replacing both `:has()` strings. This mirrors the proven predicate and keeps the current anchor rules.
- In `apps/mobile/assets/embedded/js/react-native-host.js`, use the same predicate inline in the appearance command. This host is serialized standalone, so it cannot import the Web helper. Keep its existing ES5-style syntax and regenerate `apps/mobile/src/reader/embedded.generated.ts` with `generate-assets.mjs`.
- Unit tests lock the expected ids for nested blocks and media while rejecting selectors containing `:has()`. A real Chromium 109 launched with `--disable-blink-features=CSSPseudoHas` exercises scrolling, font-size changes and Mobile setAppearance; current Chrome provides the control. A same-page comparison of the old CSS selector and the new helper also covers the selection boundary in a browser where `:has()` is available.

## Risks / Trade-offs

- Querying `div` then filtering may inspect extra nested containers. This is bounded to the article prose and only runs on anchor capture/size change; no mutation or extra scroll work. Existing scroll throttling is unchanged.
- The Mobile generated file must be regenerated, not edited by hand. The generator's existing hash check covers imported shared assets; the changed host source is part of the generated output and verified by the generated check.
