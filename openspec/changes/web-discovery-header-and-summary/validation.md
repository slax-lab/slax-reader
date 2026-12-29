# Discover header and featured summaries

## Request and hands-on acceptance

On 2026-12-29 the requester (liubo-unnoo) used the standalone Discover preview, reported that its header had not picked up the changes, then supplied a screenshot of the updated control and requested the Inbox text color and a globe. The same preview was updated and checked again. After seeing the final rendering the requester asked to submit all adjustments in a new PR. Their feedback also set the three-line summary allowance and the 320px cutoff.

## Featured summaries

In an offline Chrome preview using the page's compiled styles, VueUse directive and title callback, checked 192 combinations of pictured and text-only slides, light/dark/e-ink, four text samples and widths of 1440, 901, 900, 769, 768, 390, 320 and back to 1440 CSS pixels. Long summaries occupied three lines under a one-line headline and two under a wrapped headline. Short summaries kept their natural height. No slide overflowed horizontally. Switching between slides preserved each limit.

Captured matched desktop examples of 1+2, 1+3 and 2+2 using the supplied cover and sample copy. The last two used the same long summary and showed ellipses. All 27 Discover page tests and Web application type checking passed. No live article service was used.

## Discover header follow-up

Checked the updated Vue header templates and compiled scoped styles in an offline Chrome preview. All 144 resting cases passed across both languages, signed-in and anonymous states, three themes and widths of 319, 320, 321, 360, 390, 420, 421, 450, 480, 501, 768 and 1440 CSS pixels. At 320px the switch was hidden and skipped by Shift+Tab from My Inbox. At 321px the icon and label returned and Shift+Tab reached the switch. The theme picker expanded horizontally without pushing the account action off screen. When the expanded picker left insufficient room, the switch kept its accessible name and showed only the icon above 320px.

Verified hover and mouseout, icon click, keyboard focus and Enter with local language state. The preview did not exercise real cookie persistence or routing. All 31 Discover page and public language utility tests, Web application type checking and strict OpenSpec validation passed. ESLint reported only the existing article strip focus selector warning.

## Language icon and color

Opened the updated standalone HTML in Chrome. The globe stroke, target language and My Inbox text matched at rest in light, dark and e-ink. Verified hover, mouseout, icon click, keyboard focus and Enter. The control stayed hidden at 320px and visible at 321, 390, 768 and 1440px. All 31 focused tests passed.

## Final checks on the new branch

- `pnpm --filter @apps/slax-reader-dweb typecheck` and `pnpm --filter @apps/slax-reader-dweb build` passed with the local development placeholders from the Web guide.
- `pnpm --filter @apps/slax-reader-dweb test` passed with 3,923 tests and 3 skipped on supported Node 24.24.0. The initial run on unsupported Node 25 failed on the test environment's localStorage API.
- `pnpm --filter @apps/slax-reader-dweb exec eslint app/pages/discovery.vue app/components/PublicLanguageSwitch.vue tests/unit/pages/discovery.spec.ts` reported zero errors and one existing article strip selector warning.
- `pnpm exec openspec validate --all --strict` passed all 226 items.
- Matched 1440px light-theme captures from the previous and updated standalone previews used the same Chinese first slide and signed-in example. The single-line headline allowed two summary lines before and three after. The language switch moved from the left of the header to the right.
- The requested visual changes were verified with local data. Live account, cookie persistence and backend integration were outside this layout check. The standalone preview uses a native ResizeObserver adapter and a local toggle for language changes.
