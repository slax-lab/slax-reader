# Proposal

## Why

The Chrome Web Store rejected Slax Reader Extension 1.17.11 for remotely hosted code. Its released ZIP includes Markmap's browser plugins that insert CDN-hosted JavaScript tags when a mind map contains formulas or fenced code.

## What Changes

- Bundle the renderers, styles, and fonts that Extension mind maps need for KaTeX formulas and Highlight.js syntax highlighting.
- Remove Markmap's remote script loading path and the unused CDN worker and remote WASM loading paths in PDF.js from the shipped Extension bundle. Keep PDF title parsing and saving available through the bundled parser.
- Check the production Chrome ZIP for remote executable code and exercise the packaged mind map in Chromium with renderer CDN requests blocked.

## Capabilities

### New Capabilities

- `extension-mind-map-rendering` covers how the Extension renders formulas and code in AI summary mind maps using packaged assets.

### Modified Capabilities

## Impact

The change affects the Extension's mind-map renderer, PDF metadata build, dependencies, and Chrome ZIP. It preserves the existing mind-map entry point, layout, and controls.
