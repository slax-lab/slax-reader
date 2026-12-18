# Design

## Context

The primary action swaps keyed contents with a fade. The browser applies the enabled button styles as soon as the new bookmark state is readable, while the outgoing saved content can still be visible. The initial lookup also reserves space with an empty element. The reminder uses an 18px text line and no vertical padding.

## Goals / Non-Goals

Preserve each save state's visual treatment through the transition and keep the primary slot and the popup height stable. Keep the existing background lookup and save protocol unless reproducing the flash reveals an incorrect state response.

## Decisions

- Scope the dark treatment and its hover variant to the visual states that use it. During the fade the outgoing element keeps its own treatment even after the incoming action becomes available. Use a focused browser recording to determine whether the reported flash also includes an actual unsaved state before changing lookup logic.
- Render the loading indicator inside the existing primary slot while the bookmark state is checking. Provide a localized accessible status and a visible static indicator with reduced motion. Use the existing success and retry states once checking ends.
- Move vertical space from the reminder's outer margins into symmetric inner padding. Compare the fixed light popup at 360px on the same reminder, and check that Inbox, notification focus, and subject truncation still work.

## Risks / Trade-offs

A snapshot taken only after processing can miss the transition flash. Inspect the outgoing content during the fade and capture the transition in a short recording. Check the explicit failure path because it legitimately restores the dark save action.
