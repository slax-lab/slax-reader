# Proposal

## Why

Reader Web users cannot get back to an article they started reading. The Inbox lists bookmarks by save time and shows no reading progress, so resuming yesterday's article requires recalling its title or source and searching, then scanning results by eye. The reader already records a local reading position for every bookmark it opens, but no list surface uses it.

## What Changes

- Add a "Continue reading" strip at the top of the Reader Web Inbox, above the subscribed-collection avatar row. It shows up to three of the reader's own bookmarks that were opened, read partway (above 0% and below 95%), and last read within 14 days, most recent first.
- The strip is global to the Inbox: it does not change when a subscribed collection avatar is selected. It is hidden during search, under a source filter, outside the Inbox view, and when no bookmark qualifies.
- Each card shows the title, the site, a progress bar, and the read percentage with the last-read time. Activating a card opens the article at its saved position.
- A hover or focus "More" menu on each card offers Remove from Continue reading, Archive, and Delete. Each action takes effect immediately, the next qualifying bookmark fills the slot, and a success notice confirms it.
- Articles from other users' subscribed collections that are not saved in the reader's own library are not tracked by the strip.

## Capabilities

### New Capabilities

- `web-continue-reading`: Reader Web Inbox entry point that lists partially read bookmarks from local reading progress and lets the reader resume, remove, archive, or delete them.

### Modified Capabilities

None. The existing reading-position restoration (`web-reader-scroll-restoration`) and Inbox collection presentation (`web-collection-feed-presentation`) requirements are unchanged.

## Non-goals

- Article cover images or other recognition aids in the Inbox and search results. A separate change will address them.
- Syncing reading progress across browsers or devices. Progress stays in the current browser's local database.
- Mobile and Extension surfaces.
- A full "recently read" list or view beyond the three cards.

## Impact

- `apps/web`: Inbox page (`BookmarksPage.vue`), a new strip component, a local-first query over `local_reading_state` joined with `sr_user_bookmark`, a dismissal marker stored in the local-only reading state, and English and Chinese strings.
- No API, contract, or server schema change. The local-only PowerSync table gains one JSON field.
- Requires local-first mode; without it no reading position is recorded and the strip never appears.

## Demo approval record

| Field | Value |
| --- | --- |
| Approver | The change requester, product owner of Slax Reader |
| Date | 2026-12-16 |
| Demo | Static clickable HTML demo using the Web runtime theme tokens (temporary, not committed) |
| Covered states | Normal, single item, more candidates than the cap, loading, empty; card hover and focus, More menu, action notice |
| Covered themes | Light, dark, e-ink (§6 requires all three for the Web shell) |
| Covered widths | 1280px desktop, 768px transition, 375px narrowest |
| Decision | The updated requirements below may be implemented |

Feedback that changed the requirements:

- Placement: of an Inbox-top strip and a sidebar "Recently read" view, the Inbox-top strip was chosen; the sidebar view was dropped.
- Subscribed collections: of a global strip above the avatar row and a strip filtered by the selected avatar, the global strip was chosen.
- Collection articles: the demo marked articles from subscribed collections with the collection avatar. Saving a collection article to the reader's library creates a separate bookmark record, so the same article could appear twice with two progress values. Collection articles not in the reader's library are therefore excluded, which also removes the source marker and the collection-only menu variant.
- Card actions: Archive and Delete were added next to Remove. To keep the card uncluttered they sit in a single More menu shown on hover or focus.
- Cap: the strip shows at most three cards at every width, with no "view all" link.
- Undo (adjusted after implementation, before hands-on acceptance): the demo offered Undo after each action. The change requester dropped it for consistency with the Inbox list, whose archive and delete have no undo; each action already has a recovery path (reading further re-qualifies a removed bookmark, Archive and Trash restore the others). Undo for delete also required holding the trash write back, because trashed bookmarks leave the synced dataset.
- Card content (title, site, progress, last-read time) and the qualification rule (above 0%, below 95%, within 14 days) were accepted as demonstrated.
