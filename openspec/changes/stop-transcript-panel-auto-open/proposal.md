# Stop auto-opening the transcript panel on YouTube bookmarks

## Why

When a desktop reader opens a YouTube bookmark at `/b/:id`, the initial side-panel decision selects Transcript before every other panel, including Comments on an annotated bookmark. Slax Reader presents a saved YouTube video as long-form reading, not playback, so a cue list synchronized with the player does not serve that purpose. The panel also repeats the body whenever the body is the raw transcript, which is always the case for an annotated bookmark. It opens even when the video has no cues, showing only the empty-transcript message.

## What Changes

- The initial panel decision on `/b/:id` no longer selects Transcript. A YouTube bookmark follows the same order as every other bookmark: Comments when it has a non-deleted highlight or comment, otherwise AI when the viewer is the owner with an active subscription or the bookmark has an outline, otherwise no panel.
- The Transcript tab remains available and opens when the reader selects it.
- The current gating (narrow screens, the remembered open/closed preference, the window-width check, one decision per page load) is recorded as a spec without changing it.

## Capabilities

### New Capabilities

- `web-reader-initial-panel`: Which side panel, if any, the Web bookmark reader opens automatically when an article page loads.

### Modified Capabilities

None.

## Impact

- Web only: [`apps/web/app/pages/b/[id].vue`](../../../apps/web/app/pages/b/[id].vue) and a new unit test for the panel choice.
- No API, data, Extension, or Mobile change.
- Visible behavior: desktop readers of YouTube bookmarks see Comments, AI, or a closed panel on load instead of Transcript.
