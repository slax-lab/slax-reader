# Proposal

## Why

On browsers without CSS `:has()` support, `querySelectorAll` throws `SyntaxError` whenever a reader scrolls over an image or gap, because the reflow anchor passes a selector containing `:has()` to the browser. Font-size changes on Web and in the Mobile reader also use the same selector and fail on those devices. The error spam on every scroll pollutes client error logs.

## What Changes

- Replace the `:has()`-dependent block selection used for reading-position anchoring with an equivalent DOM traversal that does not require CSS selector support.
- Reuse one block-selection helper for the Web reflow anchor and its font-size reflow path, so both keep their existing behavior on current browsers and stop throwing on older ones.
- Update the Mobile embedded reader host with the same traversal and regenerate its embedded artifact through the existing generator.
- Add regression coverage for nested blocks, media, and browsers that reject selectors containing `:has()`.

## Capabilities

### Modified Capabilities

- `web-reader-reflow-anchoring`: anchoring and Web font-size reflow no longer require CSS `:has()` support.
- `reader-appearance-preferences`: Mobile and Web text-size changes keep the current passage on browsers without `:has()` support.

## Impact

Web reader reflow and appearance watcher, plus the Mobile embedded reader host source and its generated asset. No new tables, dependencies, queues, permissions, APIs, or UI. The unrelated `:has()` selectors in article post-processors are not changed.
