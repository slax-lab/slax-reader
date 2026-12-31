# Trial Webxtract for ordinary article saves

## Why

Reader selects between Readability and Defuddle by completeness score. The change requester wants the existing Beta group to experience Webxtract directly, including where a different extractor would win that comparison.

## What Changes

- Use the existing `WHITE_EMAILS` membership of the authenticated owner for ordinary webpage saves, including submitted page HTML and synced URL saves.
- Use only Webxtract for eligible captures. Fail the capture on an extraction error or unusable body. Neither success nor failure runs the old parsers or completeness scoring.
- Keep the current selection for other users and imports. Keep dedicated sources such as Twitter/X on their existing assembly paths.
- Preserve capture checks, title policy, image processing, paired HTML/text storage, moderation and downstream validation.

## Capabilities

### New Capabilities

- `regular-article-extraction`: select the ordinary article extractor by Beta membership and publish its result without competing scores for the trial group.

### Modified Capabilities

None.

## Impact

API Core capture dispatch, Workflow and parser, the API package and lockfile, and related tests. Use the main entry of `slax-lab/webxtract` at `3049042` with embedded Chinese extraction and rich HTML. No new service, database query, stored setting, client switch or public API field.
