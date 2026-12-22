# Web Inbox layout verification

## Requested layout

- **Continue reading — verified in Chromium with sample bookmarks.** The comparison used the Web components from origin/dev at 30ad64a1 and the working tree with identical titles and progress. In a strip measuring 884px, one and two cards changed from 287px to 436px per card and from 107px to 84px high. The title occupied a single line and showed an ellipsis on overflow. Three cards retained their original 287px width and 107px height with two title lines. The site and last-read time were absent in both versions.
- **Reading calendar — verified in Chromium with sample archive counts.** The month title changed from 16px to 14px. The final subtitle uses 90% of the 12px tag token (10.8px). The requester verified this latest adjustment in the updated preview. The current date had no inset shadow and a centered 16px by 2px rounded line below its number with zero, one and four archives. The marker computed to 50% opacity and the number stayed fully opaque in all three themes. The marker disappeared in another month and returned on navigating back.
- **Progress label — verified in Chromium.** The label changed from #6a5f52 to #9a8e7f in light mode. The dark and e-ink modes used their own light text tokens. The progress bar retained its accent color in all three modes.

## Checks

- The local harness compiled the Web Vue components with Vue 3.5.42, Sass 1.103.1, Web tokens, fonts and translations. Browser checks covered light, dark and e-ink, Chinese and English, zero to three cards, 1300px, 921px, 768px, 767px, 375px and 320px viewports. The strip retained horizontal scrolling and two-line titles below 768px. Hover, Escape focus return, keyboard removal from three to two, date selection and month navigation passed.
- The final browser run confirmed the 90% subtitle computed to 10.8px in all three themes.
- The harness used fixture bookmarks and archive counts, a local link component and substitutes for Nuxt services, storage and analytics. The screenshots use December 22, 2026. No signed-in production data was used. The full Nuxt integration, lint and typecheck were not run because workspace dependencies were unavailable.
- Vitest 4.1.12 ran tests/unit/utils/continueReading.spec.ts and tests/unit/composables/bookmark/useContinueReadingVisibility.spec.ts with a temporary Node config supplying app aliases and the client flag. All eight tests passed. Vue server rendering passed in both locales.
- OpenSpec 1.13.1 passed `openspec validate --all --strict` (213 items). `git diff --check` passed.

## Hands-on acceptance

On 2026-12-22 the change requester confirmed in this conversation that they had tried the final interactive component preview and that it met their expectations. Before acceptance, they requested preserving the narrow layout, retaining only the title and progress on cards, using a lighter progress label, and refining the marker to a 2px line at 50% opacity. After trying the initial 80% subtitle, they requested 90% of the tag size. They reviewed the updated preview and confirmed the 90% size on the same day.
