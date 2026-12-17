## Why

Web settings mount the same component for Account and Connections. The component currently renders all four entries each time, so both groups display duplicates and the section links land on identical content. In both readers, the typography panel has more controls than needed for adjusting readability. Mobile body size also leaves the article's overview excerpt at a fixed size.

## What Changes

- Render Subscription preferences under Account. Render Skills + CLI, API Key, and Third-party binding under Connections.
- Keep the three existing text sizes in the Web and Mobile HTML readers and remove the typeface selector. Preserve saved text size and use the original typeface for existing and new readers.
- Label the Mobile setting Body text size (正文字号) and apply the article's size to the article-top overview excerpt as soon as it changes.

## Capabilities

### New Capabilities

- `web-settings-sections`: unique settings entries in their designated groups, with working section links.

### Modified Capabilities

- `reader-appearance-preferences`: size-only preferences in both clients and Mobile overview excerpt sizing.

## Impact

Web signed-in settings, HTML article appearance on Web and Mobile, and the Web offline reader. This change follows the merged `add-reader-appearance-preferences` change in the same capability. Archive the predecessor before archiving this change.

The requester approved the combined implementation scope on December 3, 2026 and chose to retain Mobile 1.0.36 (build 811).
