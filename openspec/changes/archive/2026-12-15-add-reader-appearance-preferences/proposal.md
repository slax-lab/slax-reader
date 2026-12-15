# Proposal

The change requester approved this scope for implementation on December 1, 2026.

## Why

Readers need to adjust article text size and choose a typeface that is comfortable to read. Web and Mobile should offer the same choices and preserve each client's existing appearance by default.

## What Changes

- Add a localized **Reading appearance** entry to the existing reader actions for saved and shared HTML articles on desktop and narrow Web and on iOS and Android. Public Web articles with readable prose are included.
- Offer two independent controls: **Text size** (Small, Standard, Large) and **Typeface** (Original, Serif, Sans serif). Existing article and application themes continue to determine the background and text colors.
- Apply changes immediately to the open article. Remember the choices in the current browser or device and provide a **Restore defaults** action that returns to Standard and Original.
- Keep the current passage in view as text reflows and keep annotations attached to the same text. Apply local choices to cached articles where offline reading is already supported.
- Limit the effect to article prose. Titles and reader chrome, fixed-layout PDFs, images, code typefaces and third-party frames retain their existing treatment.

## Capabilities

### New Capabilities

- `reader-appearance-preferences` — Local text-size and typeface controls, rendering, reset and reading continuity for HTML articles on Web and Mobile.

### Modified Capabilities

None.

## Impact

Web saved and shared article menus and prose rendering, Mobile More actions and the mounted HTML reader, client-local preferences, localized labels, and focused tests. During implementation, document the opt-in prose typography treatment in `DESIGN.md`. Scope is limited to client-side behavior and system-available fonts.
