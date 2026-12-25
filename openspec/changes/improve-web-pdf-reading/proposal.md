# Improve Web PDF reading

## Why

Newly saved PDFs can show an export label or a numeric filename even when a legible heading is present. Desktop readers can also lose visual feedback before the first page appears and see the selection jump while dragging between lines.

## What Changes

- Choose one reliable title during new PDF acquisition. Weigh embedded fields, the complete first-page heading and source evidence. Use exact public paper identifiers when useful and preserve manual aliases.
- Apply the new title policy to new captures and uploads only. The change requester excludes historical data repair. Opening an existing document must leave the stored title, original bytes and annotations intact.
- Give the visible page priority over metadata, offscreen pages and supplementary reader features. Keep feedback visible through the first successful paint, shorten authorized file reads and bound work for long documents.
- Preserve native text selection and copy. Align the text layer with the page and keep dense lines visually distinct during a drag. Preserve keyboard access, touch interaction and existing marks.
- Deliver these changes together. Compare the same files and gestures before and after implementation in real browsers.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `pdf-bookmarks` covers title quality for new documents, progressive Web reading and consistent desktop text selection.

## Impact

The API capture and extraction paths, the internal content service, the same-origin Web file route and the inline viewer are affected. Optional page geometry in extraction metadata must remain compatible with older documents and consumers. Public identifier resolution is limited to exact identifiers from eligible public source URLs. No private PDF material is sent for recognition.

The Web reader keeps the existing article scroll, PDF.js rendering, themes, toolbar, note system and mark format. No historical scan, backfill, migration, engine replacement, OCR, native app rewrite or Extension UI change is included.
