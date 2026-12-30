# Proposal

## Why

A visitor with just a Collection code cannot open the public reader without first finding a bookmark UUID. The change requester wants to choose an article from the directory while the reading pane stays blank.

## What Changes

- Accept `/cp/{code}` and its existing English and Simplified Chinese variants as public directory links. Show Collection details and public article links without loading or selecting an article.
- On desktop, leave the right pane empty. On smaller screens, show the directory first. Follow the existing article links and restore the unselected directory on browser Back.
- Keep the existing `/c` list, two-ID article links, visibility checks and sitemap scope unchanged. A missing or closed Collection remains unavailable.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-public-collection-reader` gains a directory entry without an article ID. This is a sequential follow-up to the reader merged in #975. Its additive requirement can be archived after the original reader requirements.

## Impact

Reader Web routing, the public address matcher, the Collection read endpoint and the existing reader page. The internal API already provides the public directory. No change to storage, the API Worker, dependencies or shipped app packages is required.
