# Design

## Context

The bookmarks toolbar receives its update text separately from its avatar slot. The account's local and REST subscription queries expose the same collection list, and the page already computes query readiness. The settings page shares the bookmarks top bar and defines separate desktop and mobile navigation styles.

## Goals / Non-Goals

- Gate only the existing timestamp on a resolved empty subscription list.
- Remove the desktop sidebar frame within the current settings layout.
- Keep subscription eligibility, mobile navigation, toolbar controls, and settings section behavior in their existing scope.

## Decisions

- Supply an empty timestamp to the bookmarks toolbar until the current subscription list resolves and whenever it contains entries. Use the existing readiness and list state so changing tabs or hiding the avatars does not alter subscription status. The shared toolbar already removes its leading region when both timestamp and filter are absent.
- Remove the desktop settings navigation surface, border, and radius. Keep the narrow-screen sticky top-bar surface and its existing outline geometry in the mobile media query so it remains readable over scrolled content.
- Apply the bookmarks sidebar's 4px vertical gap between adjacent desktop links, including Account and Preferences. The narrow-screen row uses the same 4px gap horizontally.

## Risks / Trade-offs

- The timestamp depends on a resolved collection query. Cover a pending result followed by data and one followed by an empty list to catch transient timestamp display.
