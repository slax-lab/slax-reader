# Show the captured X Article title once

## Why

Slax displays the title of a saved X Article in the reader header. The updated FxEmbed article response also leads with that title, and Slax currently saves this heading as part of the body, so readers see it twice.

## What Changes

- Save a single reader title for fresh captures and recaptures of the current FxEmbed X Article format. Keep the bookmark title and omit the matching lead heading supplied with the body.
- Preserve the author byline, cover, section headings, article ending and original source URL.
- Verify the reported X status in a fresh local bookmark and capture the reader header and article ending.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `x-article-capture` — A matching title at the start of the current FxEmbed article form appears once in the reader.

## Impact

The correction belongs to the Slax API's X Article capture path. FxEmbed's standalone preview and the shared reader component can retain their current title behavior. The scope covers fresh capture and recapture without a stored-snapshot migration. Archive this follow-up after the existing `stabilize-public-article-rendering` and `fix-bookmark-capture-and-ga4-logging` X Article deltas, whose implementations are already in the base branch.
