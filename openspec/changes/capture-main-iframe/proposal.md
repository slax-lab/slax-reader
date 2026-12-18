# Proposal

## Why

A document viewer can put the whole article in one iframe. The reported Open Artifacts bookmark was marked successful with zero text: Reader saved only the embed, which the source does not allow Reader to display.

## What Changes

- On an explicit Extension save, capture the readable content of a single visible, dominant document frame when the outer page has no article of its own. Support same-origin and permitted cross-origin documents without changing the live page or collecting unrelated frames.
- For regular URL saves, use the existing single browser recovery opportunity when the source is a document frame shell or an otherwise empty app with an explicit JavaScript requirement. Request the rendered child with the parent, not by following the frame URL.
- Turn the selected child into static article markup before parsing and scoring. Keep the outer bookmark URL and title, resolve links and images against the child, and store matching HTML and text.
- Fail a recognized but unreadable document shell before publishing an empty success. Leave ordinary articles, image-only content, incidental embeds and dedicated media handling alone.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `snapshot-source-cleanup`: save the article inside a primary document frame without requiring live embedding for playback.
- `javascript-notice-recovery`: account for source-level JavaScript notices and document shells within the current one-render budget.

## Impact

Extension collection and the API regular article pipeline only. Reuse existing permissions, save requests, browser provider, parsers, sanitization and snapshot storage. No new dependency, table, queue, worker, reader UI, host-specific integration or automatic repair of existing bookmarks. A previously unrecognized eligible URL shell may incur one browser request.
