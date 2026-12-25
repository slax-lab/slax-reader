## Why

A fixed three-column grid wraps titles even when only one or two bookmarks are available and there is room for wider cards. The requester also wants a quieter sidebar calendar header and a small mark below today's date.

## What Changes

At 768px and above, give one or two cards half-row slots and truncate their titles to one line with an ellipsis. Keep the existing three-card layout. Use the lighter secondary text token for the progress label in all layouts. All cards retain the title, progress bar and percentage from the current Web design, with no site or last-read time. The requester confirmed in conversation that narrower screens should retain both horizontal scrolling and the current title treatment.

Keep the calendar title at 14px and scale the 12px subtitle to 90% (10.8px). Center a short, 2px-high rounded line at 50% opacity below today’s number, preserving activity fills.

## Capabilities

### Modified Capabilities

- `web-continue-reading`: Size desktop cards and limit title lines by the visible count.
- `web-reading-heatmap`: Update the header and current-day marker.

## Impact

Only the Web Inbox strip and sidebar calendar presentation change. Bookmark selection, progress, actions, and themes stay unchanged.
