# Web interaction verification, 2026-12-25

## Requested changes

- Verified in a local Chromium fixture. The featured story advances every four seconds, pauses on hover, allows manual selection and wraps after leaving the last story. The timer test checks the last millisecond before wraparound.
- Verified the whole card lifts 2px and scales to 102% with a stronger shadow in light and dark themes. Moving to the subscription button preserves the lift and neighboring grid positions. Reduced motion and e-ink suppress the transform. E-ink has no shadow.
- Verified the outlined Subscribe and Subscribed pills on the collection wall. During a 320px touch check, the shorter unsubscribe label moved the button onto another line before the click. Reserving both labels in one grid cell and restricting hover to supporting devices fixed the wrong target. Retested both taps at 320, 390 and 768px in all three themes. No collection dialog opened. Also checked the English unsubscribe label at 320px.
- Verified the centered Discover filter and the shared library search with the Web magnifier and clear SVGs. Filtering to one item and clearing restored all 12 sample collections and focus. Library results changed on Enter and reset on clear. Checked keyboard clearing in forced colors and the compact library toolbar with Escape. Unit tests cover history isolation and focus restoration.
- Checked the collection wall at 320, 390, 768, 769, 860, 861 and 1440 CSS pixels in light, dark and e-ink. Checked library submission and clearing at those widths. At 768px and below the Discover field takes its own row. No horizontal page overflow was observed.

## Test environment and limits

Chromium loaded local sample articles and an isolated Vue preview using Web templates and Sass, including the compiled search components. Comparison captures use the same sample content and viewport with the base templates from 56d4235c and the updated templates. The preview substitutes Nuxt routing, account context, the article list, subscription responses and analytics. It uses local component state for navigation and results. No signed-in network mutations, live account sync, native applications or production deployments were tested. Backend integration remains unverified.

## Automated checks

- Node 24.15.0 and pnpm 11.25.0, with the Web development placeholders for service configuration.
- `pnpm --filter @apps/slax-reader-dweb test` passed 3900 tests with 3 skipped.
- `pnpm --filter @apps/slax-reader-dweb typecheck` passed.
- `pnpm --filter @apps/slax-reader-dweb build` completed with the development profile and local placeholders.
- ESLint on the changed Vue and test files reported no errors and one existing scoped CSS warning for the truncated article title selector in discovery.vue.
- `pnpm exec openspec validate --all --strict` passed all 224 items. The carousel requirement comes from the merged web-discovery-width delta. Archive that change first.
- `git diff --check` passed.

## Requester review

On 2026-12-25 the requester shared local preview screenshots of the carousel, collection cards, filter alignment, clear icon and subscription button. They requested the existing Web icons and the original pill shape on the collection wall, followed by a new pull request. The updated preview uses sample data.

On 2026-12-25 the requester confirmed hands-on acceptance in Chrome and asked to submit the PR. The review covered four-second rotation, whole-card hover, the pill-shaped subscription action and search clearing. The implementer also rechecked touch hit targets after fixing the narrow layout.
