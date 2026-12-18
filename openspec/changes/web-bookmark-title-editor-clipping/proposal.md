# Keep the Web library title visible during editing

The change requester approved the proposed behavior on December 11, 2026.

## Why

When a long bookmark title enters inline edit mode, the input grows beyond the row and focusing its ending moves the beginning of the title out of view. This makes the title difficult to read and edit, especially at narrow widths.

## What Changes

- Keep the title input within the Web library row.
- Show the beginning of the title when editing opens. Let the single-line input scroll as the reader moves through the full title.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-bookmark-title-editing` gains a requirement for visible, bounded inline editing in the library. The earlier `reject-blank-web-bookmark-titles` implementation is already on `dev` and introduced this capability. Archive that change first or archive both together after this fix merges.

## Impact

The Web library's `BookmarkCell.vue` owns the affected layout and focus. The patch uses the existing editor and its save and validation paths.

## Non-goals

Title editing from the snapshot reader and title editing in other apps are outside this change.
