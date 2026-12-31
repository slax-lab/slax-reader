# Design

## Context

The fixed SnapshotSidePanel already retains tab instances. SnapshotDetailLayout applies useSnapshotLayout's push amount to article padding; the bottom toolbar also consumes it, whereas the PDF rail reads panel width directly. Both routes use these components.

## Goals / Non-Goals

Reuse this layout and the existing HTML reflow anchor. Do not split the panel tree, redesign tab content, change access checks, add a second mobile layout or alter docked breakpoints.

## Decisions

- Keep a user mode distinct from automatic free/push/push-soft. Overlay uses no push or pushed class. Keep the existing docked calculation, including partial push on small desktops; subtracting a hard article minimum from panel width could violate its 380 px minimum.
- Use one shared layout state in useSnapshotLayout and guarded browser preference helpers beside the existing open preference. Restore once on the client before auto-open evaluation. Keep explicit open/closed intent; absent that intent, do not auto-open a saved overlay on personal pages. Do not introduce auto-open on shares. Toggle via the existing rail, registry and localized accessible button; never emit a tab change for a mode switch.
- Derive effective width from the selected preferred width and viewport limit. Override the existing CSS maximum only for desktop overlay. Write preferences on explicit toggle or drag completion, never on viewport changes or each move. End drag and clear listeners/cursor on cancellation, unmount or mobile entry. No polling, resize feedback loop or new state framework.
- Separate overlay obstruction from article padding: center the bottom toolbar in uncovered space and retain the PDF rail beside the panel only while each fits. Hide controls that cannot fit, including from keyboard navigation, until space returns. Use existing layout styles and dimensions rather than a global observer. Keep panel controls reachable.

## Risks / Trade-offs

- Overlay can cover a quote or highlight → allow collapse without losing the selected mode; do not change navigation or auto-dismiss on article clicks.
- Toggling can rewrap HTML → use existing anchoring; test mid-article and smooth navigation. Overlay resizing alone must not trigger reflow of the article.
- Browser storage blocked or malformed → validate values, fall back safely, retain in-session interaction. Rollback ignores the separate preference without migrating open intent.
