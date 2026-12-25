# Proposal

## Why

The Web reader collapses line breaks in top-level comments even though replies preserve them. Readers lose the visible separation between paragraphs and list items.

## What Changes

- Preserve stored line breaks, blank lines and indentation in top-level comments on bookmark and shared detail pages while retaining natural wrapping.
- Leave keyboard shortcuts, submission, replies, quoted passages and article layout unchanged.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-reader-comment-entry`: Preserve the formatting of submitted comment text when readers view it.

## Impact

Only the top-level comment body in the shared Web snapshot card needs a style change. Existing comments benefit wherever their text still contains newlines. No API, storage or dependency changes.
