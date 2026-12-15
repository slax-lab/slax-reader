# Show one X Article title and a passive Saved state

## Why

Slax displays the title of a saved X Article in the reader header. The updated FxEmbed article response also leads with that title, and Slax currently saves this heading as part of the body, so readers see it twice. On desktop, the public reader currently gives its Saved state a second action that takes readers away from the article.

## What Changes

- Save a single reader title for fresh captures and recaptures of the current FxEmbed X Article format. Keep the bookmark title and omit the matching lead heading supplied with the body.
- Preserve the author byline, cover, section headings, article ending and original source URL.
- Present a confirmed desktop save as a passive Saved state with the existing icon and label. Remove the saved-articles tooltip and preserve the temporary email notice for eligible saves.
- Verify the reported X status in a fresh local bookmark and capture the reader header and article ending.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `x-article-capture` — A matching title at the start of the current FxEmbed article form appears once in the reader.
- `snapshot-save-presentation` — The desktop header shows a passive Saved state and the existing email notice for eligible saves.

## Impact

The title correction belongs to the Slax API's X Article capture path. The Saved state adjustment belongs to the Web public reader and its design contract. FxEmbed's standalone preview and the shared reader component can retain their current title behavior. The scope covers fresh capture and recapture without a stored-snapshot migration. Archive this follow-up after the existing `stabilize-public-article-rendering` and `fix-bookmark-capture-and-ga4-logging` X Article deltas, whose implementations are already in the base branch. Archive the Saved state follow-up after the already merged `improve-reader-fork-feedback` delta.

## Approval

The change requester confirmed the desktop Saved behavior revision on 2026-12-08 and asked for it to ship in the same draft pull request as the title correction. The reader stays on the source after a confirmed save, the saved-articles tooltip is removed, and the email notice is retained.
