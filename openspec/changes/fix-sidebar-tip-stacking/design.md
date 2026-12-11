# Design

## Context

WXT sets the injected sidebar host's positioning and stacking level through inline styles. Its Shadow DOM stylesheet also applies `:host { all: initial !important; }`, so Chromium computes `position: static` and `z-index: auto` on the host. The additional `html` rule targets no element in the shadow tree. The sidebar's own fixed elements then compete with the page through their local stacking levels.

On the reported Anthropic article at 1440 × 900, the metadata sits inside a transformed article header with `z-index: 1`. With the article top in view and the sidebar expanded, the browser hit-tests the metadata's “Tool use” link at the bubble's center. A disposable Chromium profile used a synthetic saved bookmark to show the real sidebar on the live page. Temporarily applying position and stacking to `:host` from inside the shadow tree makes the same point hit the tip.

## Decisions

Absolutely position the sidebar's `:host` at the document's top-left corner from inside its Shadow DOM, at the same importance as the reset. The selection menu uses document coordinates inside WXT's overlay, so the host's origin must stay independent of inline alignment and direction. Set the sidebar one level below the collection popup's fixed container, which Chromium computes at `2147483647`. This preserves the collector's precedence when the two surfaces overlap. Hide the host in print.

## Risks and trade-offs

The sidebar host establishes a new stacking context. Its existing full-height, 30 px edge activation strip sits above ordinary page layers along with the sidebar and can intercept clicks on webpage controls within that strip. This is the trade-off permitted by the sidebar's edge activation requirement. Verify hit testing for the tip, nearby page links, and the collection popup while both Extension surfaces overlap.
