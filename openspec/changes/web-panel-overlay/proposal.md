# Proposal

## Why

Opening the Web reader panel can rewrap the article, yet the panel stops at 680 px even when the reader wants to focus on analysis or chat. Let readers choose whether to share space or cover the article.

## What Changes

- Add one desktop toggle below collapse on personal and shared snapshots. Keep adaptive docking as the default and preserve active content.
- Allow a right-aligned overlay from 380 px to the viewport minus 64 px without moving the article or resizing the PDF.
- Remember the mode and independent widths in this browser, separately from existing open/close preferences. Preserve the mobile sheet.

## Capabilities

### New Capabilities

- `web-reader-panel-layout`: Desktop layout selection, resizing and preference restoration.

### Modified Capabilities

None. Existing reading-line anchoring still applies when docking changes article width.

## Impact

Web snapshot layout, panel controls, reader toolbar positioning, localized labels, icons and tests only. No tab redesign, Extension changes, APIs, schema changes, dependencies, queues or background processing.
