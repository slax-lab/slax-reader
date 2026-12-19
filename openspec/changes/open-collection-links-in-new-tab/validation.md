# Validation

## Automated checks

- `vitest run` over `tests/unit/components/{Collection,BookmarkList,Discovery}`, `tests/integration/pages/bookmarks`, `tests/unit/pages`, and `tests/unit/utils`: 86 files, 1141 tests passed. Run with `NODE_OPTIONS=--no-experimental-webstorage`; under Node 26 without that flag, tests that touch `localStorage` fail identically on unmodified `origin/dev`.
- New assertions: both "View collection" anchors carry the entry-attributed `href`, `target="_blank"`, and `rel="noopener"`; the subscribed control renders one interactive button plus a hidden, disabled, `aria-hidden` sizer in the revealed state.
- `eslint` on changed files: 0 errors. `vue-tsc --noEmit`: pass. `openspec validate --all --strict`: pass.

## Running-environment check (hover stability)

The local dev server has no configured API, so `/c/[id]` cannot render real collection data. The hover behavior was exercised in Chromium (Playwright 1.66) on a harness page built from the real component SCSS (compiled with the repository's `sass`), the real `/c/[id]` page SCSS, and `styles/theme.tokens.css`, with the requester's collection title and description. The pointer was moved onto the subscribed control and held still while the control width and title height were sampled every 16 ms for about one second, at viewport widths from 700 to 1400 px in 10 px steps.

- Before (`origin/dev` component): the control toggled between collapsed and revealed up to 39 times per second at 770-890 px, and the title re-wrapped between one and two lines. This reproduces the reported flicker.
- After: at all 71 widths the control revealed once and stayed revealed, and the title height did not change while hovered.

## Declared gaps

- The new-tab links were verified by unit and integration tests only; the Inbox and starred surfaces need signed-in data that the unconfigured local API cannot provide.
- Discover compact variants and light, dark, and e-ink themes were not exercised in a browser.
- Hands-on acceptance by the change requester (`DESIGN.md` §10.2) is pending and is not a declarable gap.
