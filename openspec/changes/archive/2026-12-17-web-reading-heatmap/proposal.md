## Why

Readers want to see how their archived reading is distributed across days and months from the Web library.

## What Changes

- Add Reading calendar, a collapsible archive calendar below the desktop library navigation, and an account-scoped visibility switch in Web Preferences. Show it when the current account's local bookmark data is ready, including during a disconnect if the cache remains readable.
- Show five intensity levels for both daily and monthly counts. Selecting the 14 px month label opens the anchored month picker, which supports switching years.
- Count currently archived, non-deleted bookmarks by the local calendar date of their PowerSync `archived_at` value. Use Q9 first-party click events to measure active use.

## Non-goals

No new server code, endpoints, storage tables, synchronization rules, dependencies, polling, or historical archive journal.

## Capabilities

### New Capabilities

- `web-reading-heatmap`: A Web library calendar of archived bookmarks with month navigation and local visibility preferences.

## Impact

Web library sidebar, Web Preferences, and local PowerSync reads. Q9 is tracked in [slax-reader-event-tracking#5](https://github.com/slax-lab/slax-reader-event-tracking/pull/5).

## Demo and review

The change requester reviewed the interactive demo and approved implementation in conversation on 2026-12-11. They requested the existing brown Web theme and at least five levels, one colored cell per month, an anchored month picker with year navigation, and default visibility with a sidebar collapse control and a Preferences switch. The desktop demo covered calendar and month selection, expansion, visibility, and simulated archive data. The requester approved the final client-only plan using PowerSync `archived_at` and the 300 ms hover threshold.

During local acceptance, the requester asked to restore filled intensity cells, pair the fold animation with a visible fade, increase the sidebar inset, and add a leading icon to the title.

The requester also asked for a quicker disclosure transition with ease-in-out timing.

The requester asked for a lighter selection marker that fits the warm calendar palette and requested a softer outline after trying the first revision.

The requester refined the hierarchy so the hover outline is lighter than the selection outline.

On 2026-12-11, the change requester accepted the implemented Web UI after reviewing it in the local environment and authorized opening the Web pull request.

On 2026-12-15, the requester asked to align the heading with the library navigation, remove the inline month arrows and footer note, and show stronger daily colors starting at three bookmarks.

The requester accepted these changes in the full local bookmarks page on 2026-12-15.

On 2026-12-15, the change requester approved implementing the interactive sidebar module after trying the seeded preview. The preview showed the navigation-height collapsed row, the shared expanded surface, date selection, the month picker, the light, dark, and e-ink modes, and the desktop visibility boundary. The requester asked the whole surface to follow pointer hover, then approved the 200 ms ease-in-out disclosure and the softer hover tint. The redesign restyles the shared surface for existing calendar states.

The requester refined the module so its shared hover tint follows the heading button rather than the entire pointer area. Moving into the calendar restores the normal module surface.

On 2026-12-15 the requester chose the UI name Reading calendar (阅读日历) and authorized publishing the module and updated screenshots in the existing pull request.

On 2026-12-16 the requester confirmed the follow-up scope after using the merged calendar. Q9 drops hover as a usage signal, the year and month label uses 14 px, and the module appears only in the desktop sidebar when local bookmarks are readable. The requester confirmed that a readable cache for the current account remains eligible during a disconnect.

On 2026-12-17 the requester asked to remove the month trigger chevron, reduce the calendar glyph, match the desktop navigation text and hover colors, and keep the expanded surface steady when the pointer returns to the heading.

The requester also asked to show the displayed month's total below the grid while no day is selected. A month with zero archives has no total label. This follow-up uses a separate pull request because the sidebar styling changes have merged.
