# Design

## Context

WXT sets the injected sidebar host's positioning and stacking level through inline styles. Its Shadow DOM stylesheet also applies `:host { all: initial !important; }`, so Chromium computes `position: static` and `z-index: auto` on the host. The additional `html` rule targets no element in the shadow tree. The sidebar's own fixed elements then compete with the page through their local stacking levels.

On the reported Anthropic article at 1440 × 900, the metadata sits inside a transformed article header with `z-index: 1`. With the article top in view and the sidebar expanded, the browser hit-tests the metadata's “Tool use” link at the bubble's center. A disposable Chromium profile used a synthetic saved bookmark to show the real sidebar on the live page. Temporarily applying position and stacking to `:host` from inside the shadow tree makes the same point hit the tip.

## Decisions

Apply relative positioning and the elevated stacking level to the sidebar's `:host` rule inside its Shadow DOM, at the same importance as the reset. Set the sidebar one level below the collection popup's fixed container, which Chromium computes at `2147483647`. This preserves the collector's precedence when the two surfaces overlap. Keep the existing print rule and the sidebar's existing edge activation area.

## Risks and trade-offs

The sidebar host establishes a new stacking context. Verify hit testing for the tip, nearby page links, and the collection popup while both Extension surfaces overlap.
