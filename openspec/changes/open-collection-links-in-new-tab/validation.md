# Validation

## Automated checks

- `vitest run` over `tests/unit/components/{Collection,BookmarkList,Discovery}`, `tests/integration/pages/bookmarks`, `tests/unit/pages`, and `tests/unit/utils`: 86 files, 1141 tests passed. Run with `NODE_OPTIONS=--no-experimental-webstorage`; under Node 26 without that flag, tests that touch `localStorage` fail identically on unmodified `origin/dev`.
- New assertions: both "View collection" anchors carry the entry-attributed `href`, `target="_blank"`, and `rel="noopener"`; the subscribed control renders one interactive button plus a hidden, disabled, `aria-hidden` sizer in the revealed state.
- `eslint` on changed files: 0 errors. `vue-tsc --noEmit`: pass. `openspec validate --all --strict`: pass.

## Running-environment check (hover stability)

Before the local API environment was prepared, `/c/[id]` could not render collection data, so hover stability was first measured on a harness. The hover behavior was exercised in Chromium (Playwright 1.66) on a harness page built from the real component SCSS (compiled with the repository's `sass`), the real `/c/[id]` page SCSS, and `styles/theme.tokens.css`, with the requester's collection title and description. The pointer was moved onto the subscribed control and held still while the control width and title height were sampled every 16 ms for about one second, at viewport widths from 700 to 1400 px in 10 px steps.

- Before (`origin/dev` component): the control toggled between collapsed and revealed up to 39 times per second at 770-890 px, and the title re-wrapped between one and two lines. This reproduces the reported flicker.
- After: at all 71 widths the control revealed once and stayed revealed, and the title height did not change while hovered.

## Hands-on acceptance

On 2026-12-19 the change requester exercised the change in a local environment running this branch (local API Workers on `localhost:8787`, local PowerSync, Web dev on `localhost:3000`) with a local test account: subscribing to a local collection, hovering the subscribed control on its collection page, opening "View collection" from the Inbox collection header and from the starred-bookmark card, and checking Discover. The requester reported that all interactions behaved as expected and accepted the change.

## Declared gaps

- Light, dark, and e-ink themes were not exercised in a browser; the harness and the hands-on session used the default light theme.
- Discover compact variants were checked only during hands-on acceptance, without automated layout measurement.
- The installed-PWA click handling was verified by unit tests only.