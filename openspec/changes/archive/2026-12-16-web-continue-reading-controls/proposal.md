# Proposal

## Why

The Continue reading strip occupies the top of the Reader Web Inbox whenever a partially read bookmark exists, and readers who do not want it have no way to turn it off; Remove only hides one card. The strip also has no measurement: cards open articles with the generic `bookmarks` entry, so opens from the strip cannot be told apart from Inbox rows, and its actions are not tracked.

## What Changes

- Add a close control to the Continue reading heading. Closing hides the whole strip for the current account in this browser and shows a notice that it can be turned back on in Settings, with a link to Settings.
- Add a "Continue reading" switch to the Web settings page (`/user`), next to the existing Reading calendar switch, to show or hide the strip.
- Track usage per the event-tracking dictionary (question Q10, slax-reader-event-tracking#6): card opens report `bookmark_opened` with `opened_from=continue_reading`; Remove, Archive, Delete, the heading close control, and both directions of the settings switch report `element_clicked` with their registered `element_id`. No exposure event.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-continue-reading`: adds the reader-controlled visibility preference and usage tracking. Existing requirements are unchanged; the strip additionally stays hidden while the preference is off.

## Non-goals

- An exposure or impression event for the strip.
- Syncing the visibility preference across browsers or devices.
- Changing the strip's qualification rules, card content, or menu actions.

## Impact

- `apps/web`: `ContinueReadingStrip.vue`, `BookmarksPage.vue`, `pages/user.vue`, a visibility composable modeled on `useReadingHeatmapVisibility`, `utils/eventAttribution.ts`, the reader page `bookmark_opened` entry list, and English and Chinese strings.
- No API, contract, or server change. Events use the existing first-party `/events` endpoint.
- Depends on slax-reader-event-tracking#6 for the registered names, and on slax-reader#859 (archive of `web-continue-reading`) being merged before this change is archived.

## Demo approval record

| Field | Value |
| --- | --- |
| Approver | The change requester, product owner of Slax Reader |
| Date | 2026-12-16 |
| Demo | Static clickable HTML demo using the Web runtime theme tokens, with an event panel listing the events each action reports (temporary, not committed) |
| Covered states | Strip visible, close control (text and icon variants), close notice with Settings action, Settings row highlighted after the action, switch off and on, strip restored |
| Covered themes | Light, dark, e-ink |
| Covered widths | Desktop, 768px, 375px |
| Decision | The updated requirements may be implemented |

Decisions from the demo:

- The close control is a text button reading "关闭" / "Close", not an icon, so it is not mistaken for closing a single card.
- Closing takes effect immediately without a confirmation step; the notice and the Settings switch are the recovery path.
- The Settings row is labeled "显示继续阅读" / "Show Continue reading" with the description "在收件箱顶部列出读到一半的文章" / "List partially read articles at the top of the Inbox", placed directly below the Reading calendar switch.
- The close notice keeps its "去设置" / "Go to Settings" action; following it opens Settings and briefly highlights the Continue reading row.
