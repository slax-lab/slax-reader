# Discover text layout verification

Verified in Chrome with an offline Vue fixture, compiled Web styles, a synthetic long collection name and the sample source newsletter.pragmaticengineer.com. The fixture substitutes articles, account state, routing and subscription updates. No live services were used.

- Checked Chinese and English at 320, 390, 768, 769, 1024 and 1440 CSS pixels in light, dark and e-ink modes. The collection and action shared a row, long collection names used ellipses, the source took priority over the date and the rows aligned across cards. Only desktop English cards use a wider minimum.
- Toggled the inline subscription at 320px in each language and checked that the collection name retained space.
- The Discover page, discovery utilities and subscription button Vitest suites passed all 48 tests. These include the hostname fallback, a missing date and a missing source.
- Web type checking passed. Changed-file ESLint reported no errors and one existing warning for the truncated headline focus selector.

## Narrow strip review follow-up

Compared compiled styles before and after the fix in the same offline Chrome fixture. In English at 320px, cards previously filled the 264px strip. They now measure about 190px, leaving about 60px of the second card visible after the 14px gap. At 390px and 768px, card width dropped from 270px to 240px. English and Chinese widths matched at 320, 375, 390 and 768px. Desktop widths stayed unchanged at 769, 1080 and 1440px. Checked light, dark and e-ink modes.

The previous English subscribed control reserved both labels and left zero width for the name at 320px with the new column width. Reusing the single-label layout left about 63px for the name. Verified subscribe and unsubscribe with pointer, hover, keyboard and simulated touch at 320, 360, 390 and 768px. The 48 focused tests passed again after this CSS change.

## Source priority follow-up

Rechecked the recent article strip after the requester changed the priority. In Chrome at 320px in English, “Similar to your saves” and sspai.com fit together, and the date and separator disappear together. In Chinese at 1080px the same short hostname and full date fit on one line. The longer newsletter hostname gets all space beside the recommendation and truncates only when it still cannot fit without the date.

Checked 768 combinations in the offline preview with and without a recommendation, short, long, unbroken or missing sources, and present or missing dates. Exercised both languages and all three themes at 320, 375, 390, 768, 769, 1080 and 1440 CSS pixels and back to 320. In every case, removing the date left the source width unchanged. No partial dates or dangling separators appeared. The 48 focused Web tests passed again.

## Featured stories

Verified both pictured and text-only stories in the local Chrome preview at 320, 390, 768, 769, 900, 901 and 1440 CSS pixels. Tested short text, a long headline only, a long unbroken summary only and long Chinese text in both slots. All 56 cases kept short content at one line and clamped long text to two lines without horizontal overflow. Visually confirmed both ellipses in the desktop capture. All 26 Discover page tests passed.

## Collection wall

Verified both line combinations in Chrome with the name “用数据看 AI：Epoch 与 METR 研究” and a shorter neighboring name. The preview used one line below a two-line name and two lines below a single-line name. The card footers aligned in each row. Checked 12 cards in light, dark and e-ink at 1440, 1080, 769, 768, 601, 600, 390 and 320 CSS pixels and back to 1440. Also switched a rendered name between short, long Chinese and unbroken Latin samples. Captured matched Chinese light-theme views at 1440 CSS pixels.

The offline preview uses the browser ResizeObserver directly to run the component callback. The page test simulates heading size changes through the VueUse observer, including a return to one line. Live personalized results and authenticated subscription persistence were outside the offline layout check.

## Pre-PR acceptance

On 2026-12-25, the requester (liubo-unnoo) tried the long-text Chrome preview and confirmed the changes met expectations. They checked the first featured story and second recent article card after the two-line limits, inline subscription control, revised recommendation copy and source truncation were applied. The requester then asked for a separate three-line limit on collection cards. After trying the updated preview with the video games and Epoch/METR cards the same day, they confirmed both line combinations and asked to submit together.

Captured matched before and after views at 1080 CSS pixels in Chinese, light theme, with identical sample content. The long collection name previously displaced Subscribe and the long hostname moved the date to another line. Both rows now fit. The featured headline and summary each went from three lines to two.

The requester then specified 24px carousel position bars. Re-verified all four at 320 and 1080 CSS pixels in Chrome. Each bar measured 24px with an 8px gap and a 32 × 32px button. Hover and mouseout, click, Tab focus and Enter selection passed.

## Repository checks

- `pnpm --filter @apps/slax-reader-dweb test` reported 3,902 passed and 3 skipped.
- `pnpm --filter @apps/slax-reader-dweb typecheck` passed.
- `pnpm --filter @apps/slax-reader-dweb build` passed with local development settings. After the final indicator width adjustment, reran the Discover page suite (26 passed), carousel ESLint and the browser checks above.
- `pnpm exec openspec validate --all --strict` passed all 225 items.
