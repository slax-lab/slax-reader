# Stabilize Web article first paint

## Why

The change requester reviewed the December 20 production results and approved the Web experiments and header fix in conversation. Three paragraph fixtures accounted for 217 of 371 mobile article LCP misses. A WeChat article shifted by 207 pixels when the client hid the metadata paragraph after paint.

## What Changes

- Match first paint to the reader's final treatment of leading WeChat metadata without removing source content.
- Measure the blocking styles on paragraph pages. Retain a loading change only if the paired experiment supports it and controls preserve functionality.
- Keep document and proxy diagnostics under the separate diagnose-public-article-lcp change.

## Capabilities

### New Capabilities

- `web-article-first-paint` covers initial Web article layout and styling through hydration.

## Impact

Web article presentation, tests and local browser evidence. No capture, storage, permission, native app or contract change.
