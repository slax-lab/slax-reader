## Why

The Discover page uses a wider frame than the Inbox. The brand and theme control move when readers switch between the pages, and the language switch moves when the theme control mounts.

## What Changes

Use the Inbox shell width and 28px side padding for the Discover header and main column. Align the shared controls with the Inbox and reserve the theme switcher's space during initial rendering.

On wide screens, allocate 40% of the available width to the lead image and 60% to the copy after subtracting the column gap. Center the two columns vertically and retain the existing image ratio, stacked layout and text-only fallback.

Place borderless subscription actions beside Discover article collection names. Show a plus icon with Subscribe, keep Subscribed next to the name and reveal Unsubscribe without a background or outer border on hover or keyboard focus.

Combine the lead and up to three secondary articles into a single rotating feature. Use a six-second interval with clickable position bars aligned with the left edge of the cover. Retain the original ranking, fallback behavior and article attribution.

Use a subtle hover zoom on article covers. Give the recent article strip a lighter, thinner scrollbar and let truncated titles expand into the metadata space on hover or keyboard focus.

Scale the Daily Reader masthead continuously from 32px at a 320px viewport to 54px at the 1200px shell width. When there are no collections, lower the empty message and actions together, allowing less space above them on short screens. Place the topic question below the empty heading and center both suggestion actions 32px below the question. Show the topic question and both actions directly on the page background below the collections, separated by a full-width divider.

## Capabilities

### Modified Capabilities

- `collection-discovery` gains a shared header and content alignment requirement. Sequence this after `fix-discovery-preference-and-theme-cache`, which covers separate cache and ranking behavior.

## Impact

Web Discover layout and the Web Inbox top bar change. Match the Discover icon-only brand on both pages at 420px or less and keep its accessible name. Keep the existing navigation actions and article data.
