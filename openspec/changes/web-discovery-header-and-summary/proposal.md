## Why

The two-line summary limit leaves room unused when the featured headline fits on one line. The language switch sits among brand and theme controls and lacks a visual cue for readers looking for their language.

## What Changes

- Allow three summary lines below a one-line headline and two below a wrapped headline. Recalculate on layout changes for each slide.
- Place the language button before My Inbox or Sign in. Use a decorative globe and match the resting Inbox label color. Keep the public Collection button text-only.
- Hide the Discover language switch at 320 CSS pixels and below. Above that threshold keep the globe accessible if the expanded theme selector leaves too little room for the label.

## Capabilities

### Modified Capabilities

- `collection-discovery` follows the merged `web-discovery-strip-overflow` change (#955). Apply its featured story requirement first when archiving.

## Impact

Only the Web Discover header and featured stories change. Language routing, preferences, ranking and subscription behavior remain unchanged.
