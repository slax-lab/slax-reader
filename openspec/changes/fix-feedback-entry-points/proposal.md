# Proposal

## Why

Web settings and onboarding send unsupported feedback origins, so valid reports fail before saving. The Mobile reader bridge also sends an unsupported origin despite having bookmark context.

## What Changes

- Submit Web settings and onboarding reports as `inbox` without a bookmark.
- Submit Mobile reader feedback events as `bookmark_detail`, like the toolbar, retaining the current bookmark UUID and target URL.
- Keep other entries, consent, diagnostic attachments, presentation and server validation unchanged.

## Capabilities

### New Capabilities

- `feedback-entry-points`: Classify general and bookmark feedback using existing API values.

### Modified Capabilities

None.

## Impact

Web and Mobile callers and their regression tests only. No API, schema, shared contract or Extension changes. Installed Mobile clients need an update to receive the fix.
