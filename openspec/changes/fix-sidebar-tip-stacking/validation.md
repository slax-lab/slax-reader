# Validation

## Reported outcome

**Verified in Chromium.** The “Pages saved!” tip remains visible above the Anthropic article's metadata, and clicking the overlap dismisses the tip without opening the underlying article link.

- Built the baseline from `origin/dev` at `614d3c3b2` and the candidate from the same source with the stacking fix. Loaded each unpacked MV3 extension in a separate Chrome 158.0.8127.108 profile. The live article was opened at the reported fragment and scrolled back to the article header, where the metadata overlaps the tip at a 1440 × 900 viewport.
- In the baseline, the panel host computed to `position: static` and `z-index: auto`. The browser hit the underlying “Tool use” link at the tip's center (1293, 450). In the candidate, the host computed to `position: relative` and `z-index: 2147483646`. A mouse click at the same point dismissed the tip and kept the current URL. The “Tool use” link was again hit-testable after dismissal.
- With the tip open, the adjacent “Engineering” link outside the tip received a real mouse click. The Extension's More panel opened and collapsed normally. Print media hid the sidebar. At 768 × 600 the controls stayed at the browser edge and the middle of the page remained hit-testable.
- In a 390 × 230 test page, the sidebar remained usable over a page overlay with `z-index: 1000000`, and a page button outside the Extension received clicks. The actual Extension collection popup received hit testing at its intersection with the sidebar and closed via its button. An HTML dialog opened with `showModal()` took precedence over the sidebar in the same region.

## Dependencies and coverage

The desktop check used the live Anthropic article, Chromium hit testing, and the unpacked Extension's real Vue components. Disposable test copies supplied a synthetic saved bookmark to the sidebar. The narrow page was a local browser route fixture, and its real collection popup received a synthetic success result after the Extension runtime's normal popup-open message. These checks exercise rendering, layering, and pointer interaction. A live account save and Firefox were outside the browser coverage. Before and after screenshots show the 1440 × 900 article header with the English tip open in the Extension's shipped appearance.

## Automated checks

- `pnpm extension -- build` passed on the baseline and candidate using local placeholder configuration.
- `pnpm --filter @slax-reader/contracts typecheck`, `pnpm extension -- typecheck`, and `pnpm --filter @slax-reader/selection typecheck` passed.
- `pnpm extension -- test` passed all 165 tests in 33 files.
- `pnpm exec openspec validate --all --strict` passed all 229 items.
- `git diff --check` passed.

## Hands-on acceptance

The change requester exercised the fix on 2026-12-11 in the isolated Chrome test window. They accepted that clicking the tip dismisses it without navigating the article. No adjustments were requested.

## Extension version

The change requester confirmed on 2026-12-11 that the Extension source version stays at 1.17.7.
