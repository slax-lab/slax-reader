# Proposal

## Why

On a Reader Web snapshot page, ⌃⇧Z on macOS and Ctrl+Shift+Z elsewhere open and close the side panel. Opening the AI Chat panel moves focus into its message box, and the shortcut handler ignores the key whenever focus is in any text field so that native redo keeps working. The reader therefore cannot close the panel with the same shortcut that opened it. The change requester confirmed this: the shortcut works again only after clicking the article body.

On macOS the native redo is ⌘⇧Z, so ⌃⇧Z does not need to yield to text fields. The handler also accepts ⌘⇧Z as the shortcut on macOS, which is what makes yielding necessary there. On Windows and Linux, Ctrl+Shift+Z is a native redo, so the conflict is real.

## What Changes

- macOS: only ⌃⇧Z toggles the side panel, including when focus is in a text field. ⌘⇧Z no longer toggles the panel and stays native redo everywhere. **BREAKING** for anyone who used ⌘⇧Z to toggle the panel; the displayed shortcut has always been ⌃⇧Z.
- Windows and Linux: Ctrl+Shift+Z toggles the side panel when focus is in a text field inside the side panel, such as the AI Chat message box or the comment composer. Text fields outside the side panel keep native redo. Ctrl+Y remains available for redo inside the panel.
- Closing the panel with the shortcut moves focus out of the hidden panel.
- The shortcut keys, their label, and the Extension are unchanged.

## Capabilities

### New Capabilities

- `web-snapshot-panel-shortcut`: Keyboard toggling of the snapshot side panel on Reader Web.

### Modified Capabilities

None.

## Impact

- `apps/web/app/pages/b/[id].vue` shortcut handler.
- A test for the handler under `apps/web/tests/`.
