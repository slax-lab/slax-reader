## Why

The Discover page uses a wider frame than the Inbox. The brand and theme control move when readers switch between the pages, and the language switch moves when the theme control mounts.

## What Changes

Use the Inbox shell width and 28px side padding for the Discover header and main column. Align the shared controls with the Inbox and reserve the theme switcher's space during initial rendering. Tighten the My Inbox link to 32px high with 12px horizontal padding, retaining a 40px touch target on coarse pointers.

On wide screens, allocate 40% of the available width to the lead image and 60% to the copy after subtracting the column gap. Start the copy 28px below the top of the cover on every slide, leaving unused space below shorter stories. Retain the existing image ratio, stacked layout and text-only fallback.

Place borderless subscription actions beside Discover article collection names. Show a plus icon with Subscribe, keep Subscribed next to the name and reveal Unsubscribe without a background or outer border on hover or keyboard focus.

Combine the lead and up to three secondary articles into a single rotating feature. Use a six-second interval with clickable position bars aligned with the left edge of the cover. Retain the original ranking, text-only lead fallback and article attribution.

Give featured and recent article covers a fixed 1px inner border in black at 3% opacity, retaining the high-contrast e-ink border. Use a subtle hover zoom on article covers. Use same-size navy placeholders for missing or loading strip covers, with a staggered pulse while visible. Fade the edges where more articles can be reached by scrolling. Keep titles and metadata aligned across all cards. Reveal the thinner scrollbar while scrolling and let truncated titles expand into the metadata space on hover or keyboard focus.

Use the thin rule between the strip and collection wall as the scrollbar track. Give both sections the same 40px gap from the divider to the heading. Set collection names to 20px above 768px and retain 17px on smaller screens. Give every collection panel a consistent solid surface, a fine outline, dark-on-light or light-on-dark text and an outlined subscription action. Keep the editorial colors on cover artwork. Blur the artwork behind collection badges using the shared Web theme filter, retaining the existing tint and e-ink fallback.

Scale the Daily Reader masthead continuously from 32px at a 320px viewport to 54px at the 1200px shell width. When there are no collections, lower the empty message and actions together, allowing less space above them on short screens. Place the topic question below the empty heading and center both suggestion actions 32px below the question. Show the topic question and both actions directly on the page background below the collections, separated by a full-width divider.

## Capabilities

### Modified Capabilities

- `collection-discovery` gains a shared header and content alignment requirement. Sequence this after `fix-discovery-preference-and-theme-cache`, which covers separate cache and ranking behavior.

## Impact

Web Discover layout and the Web Inbox top bar change. Match the Discover icon-only brand on both pages at 420px or less and keep its accessible name. Keep the existing navigation actions and article data.
