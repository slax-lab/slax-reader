# Design

## Context

- The Inbox header action (`openCollectionHome` in `BookmarksPage.vue`) and the starred card action (`viewCollection` in `StarredSharePrompt.vue`) are `<button>`s that call `navigateTo(url, { external: true })`. The full-page navigation exists so `/c/[id]` runs its SSR logic. The Inbox URL carries `_slax_entry=inbox` from `eventEntryUrl`, which is URL-based and works in a new tab.
- The collection hero (`.cp-hero` in `pages/c/[id]/index.vue`) is a grid: `minmax(0, 1fr) auto`, `align-items: end`. The actions column holds the share button and `SubscribeCollectionButton`.
- `SubscribeCollectionButton` in the subscribed state shows "Subscribed" and on `:hover`/`:focus-visible` animates a divider and "Unsubscribe" from `max-width: 0` to `8em`. The button grows, the `auto` column grows, the title column shrinks and re-wraps, the hero height changes, and the bottom-aligned button moves. The pointer leaves the button, it collapses, and the loop repeats (observed in the change requester's screen recording).

## Goals / Non-Goals

**Goals:** new-tab navigation for the two "View collection" actions; a hover-stable subscribed control.

**Non-Goals:** changing the control's visual design or copy; changing Renew, Go to Inbox, or other navigation; changing analytics events.

## Decisions

### Use anchors with `target="_blank" rel="noopener"`

Replace both buttons with `<a>` elements whose `href` is the existing URL. A real link gives middle-click, modifier-click, and copy-address behavior, needs no popup-blocker handling, and the new tab still loads `/c/[id]` through SSR. `noopener` keeps the opened page from reaching the reader's page. Alternative considered: `window.open(url, '_blank', 'noopener')` in the click handler; rejected because it loses native link gestures and accessibility semantics. Existing button styling moves to the anchor; focus-visible styling must be kept.

In an installed PWA window, a plain primary click is intercepted and navigates in place, matching the existing `pwaOpen` helper, so the PWA does not spawn a separate browser window. Modified and middle clicks keep native link behavior.

The Renew action keeps same-tab navigation because renewal is a task that continues on the collection page.

### Reserve the expanded width so hover cannot reflow the page

The control's layout footprint must not change between collapsed and revealed states. The implementation reserves the revealed width in layout and reveals the unsubscribe affordance within that reserved space, so the hero grid columns and title wrapping stay constant. On the collection page the actions column is end-aligned, so the share button keeps a fixed position relative to the reserved width. Alternatives considered:

- Overlaying the revealed part with absolute positioning: rejected because on the collection page it grows over the share button.
- Debouncing or delaying hover: rejected because it only slows the loop and leaves the layout jump.
- Removing the hover reveal: rejected because it changes the approved design.

The implementation stacks the real control and a hidden, disabled, `aria-hidden` copy of its revealed state in one grid cell. The copy is the same element type, so user-agent button fonts size it identically, and its flex items do not shrink, so a tight row cannot squeeze the reserved width. The real control aligns to the end edge and reveals within that width; the acceptance check is that hover causes no layout shift. The fix lives in the shared component so Discover surfaces get the same guarantee.

## Risks / Trade-offs

- [Collapsed control looks wider or leaves a gap] → Keep "Subscribed" aligned so the collapsed appearance matches the current design as closely as possible; confirm in hands-on acceptance at desktop and narrow widths and in light, dark, and e-ink themes.
- [Longer translations exceed the reserved width] → Reserve the width from the rendered label, not a fixed em value.
- [Compact Discover variants change size] → Regression-check Discover cover, drawer, and chip surfaces.
