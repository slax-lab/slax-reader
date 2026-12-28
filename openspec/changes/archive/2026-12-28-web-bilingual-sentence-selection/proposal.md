# Restore sentence selection in the bilingual Web reader

## Why

Turning on translation in an HTML snapshot breaks Alt (Option on macOS) sentence preview, click and drag. Choosing the source language still leaves translation on, so readers must turn translation off to recover the gesture.

## What Changes

- Preview and select the sentence under the pointer on either a source or a translated line. A click selects that sentence alone, not its counterpart.
- Extend a drag in either direction as one continuous selection in reading order. The change requester chose to include intervening translations rather than skip them.
- Keep the existing menu for the selected text. Only safely mapped source selections can offer annotation actions. Copy and Chat retain visible text and line breaks.
- Keep the gesture working when the target matches the source, translations arrive, the language changes, or translation is turned off and on again. Preserve ordinary selection and existing mark interactions.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-reader-sentence-selection`: Specify how the existing gesture works across bilingual rows, mode changes and selection actions.

## Impact

Web HTML snapshot reader only. Share the existing gesture logic between the original and bilingual views while keeping their current menus and annotation handling. No changes to translation requests, language detection, stored marks, Chat payload formats, backend APIs, dependencies, PDFs, mobile apps or extensions.
