# Reject missing article captures

## Why

The November 24 Web feedback reported that saving a missing URL produced a successful snapshot of an error page. The regular crawl path still passes ScrapingBot bodies to the parser when the provider reports an original-page error.

## What Changes

- End a regular URL capture as failed when the primary or fallback provider explicitly reports HTTP 404 or 410 from the source. Preserve the saved URL so its owner can retry.
- Show the existing failed capture state in the Web library and on an owner revisit of the reader URL. Give the owner access to the existing URL capture retry action.

## Capabilities

### New Capabilities

- `regular-article-capture-failure` records confirmed missing sources as failed captures and exposes their recovery path in Web.

### Modified Capabilities

None.

## Impact

- API regular fetch adapters and crawl workflow, with coverage for provider and origin status handling.
- Web bookmark rows, owner snapshot error presentation, and English and Chinese labels. REST and PowerSync use the existing capture status.

## Non-goals

- In-place URL editing, historical repair of captures previously marked successful, and heuristic detection of error pages served with HTTP 200 are outside this change.

## Review status

The change requester approved implementation on November 30, 2026, and requested a regression review after the fix.
