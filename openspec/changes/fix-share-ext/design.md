## Context

The two native share entry points run without React Native. Android reads the intent directly. The iOS extension examines attachments before calling its collector.

## Goals / Non-Goals

Keep the existing one-link save, sign-in handling, and timeout lookup. No batch saving, title guessing, new permissions, or UI changes.

## Decisions

- Extract in each native target. A JavaScript parser would require launching the main application. Apply the same test inputs on both platforms.
- Only consult iOS text after structured extraction fails. This avoids a caption replacing an explicit link and unnecessary loads on Safari shares.
- Pass only the selected URL to collection and existing redaction. Allow the fixed source value `text` through both diagnostic filters.

## Risks / Trade-offs

Several links can be ambiguous. Keep the existing first-link behavior. Exercise the exact URL, separated metadata and no-link cases against native code.

## Migration Plan

Regenerate the iOS extension with the existing plugin and ship new native builds. Reverting the native change restores previous extraction without migrating saved data.
