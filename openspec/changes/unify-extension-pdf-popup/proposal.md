# Proposal

## Why

Saving a PDF from the toolbar closes the new popup and moves feedback into the document. Reopening the popup on a local file still offers Save, even after a successful upload. The change requester wants one place to follow the save and the freedom to dismiss the popup while the work continues.

## What Changes

- Keep the current toolbar popup open after Save on an online or already-open local PDF, including entry via Alt+Y. Use the existing primary button, saving animation, Inbox and reminder layout. Show no additional page overlay for this flow.
- Continue preparation, URL submission and file upload when the popup closes or focus changes. Reopening on the same document and account shows current progress, completion or recovery. Repeated actions share one active submission. After a successful local upload, the context menu can show the valid receipt without sending the file again. Only an explicit Cancel requests cancellation.
- For online PDFs, show Submitted while processing and offer View details once the synced bookmark is readable. For local uploads, show Saved after a valid acknowledgement and open the returned reader UID, even while text extraction continues.
- Keep file permission instructions, Labs guidance, sign-in recovery, cancellation and explicit retry accessible from the popup. Preserve local path privacy, source binding and the current upload limits.
- Keep ordinary webpage collection and the existing context-menu overlay. Closing or navigating the source document and restarting the browser remain distinct from dismissing the popup. This change adds no durable upload queue or cross-session local file history.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `extension-action-popup` adds PDF progress, result, recovery and reopening behavior to the current action card.
- `extension-pdf-saving` replaces mandatory in-page feedback for toolbar saves, preserves context-menu feedback and defines how PDF operations survive popup dismissal.

## Impact

The Extension popup, background dispatch and operation state, injected PDF frame, localized copy and browser tests change together. Update the surface description in DESIGN.md §4.3 during implementation. The existing URL-save and private PDF upload APIs, browser permissions and Web reader routes remain unchanged. No new runtime dependency is planned.

## Demo approval

On 2026-12-16 the change requester reviewed the clickable demo and approved implementation as presented, with no requested adjustments. The approved flow keeps Save, the disabled saving treatment, Cancel, Inbox, reminders and local or online results in the existing light toolbar card. Dismissal and tab switching preserve work. Reopening restores progress or the result. The demo also covered empty Inbox, permission settings, Labs, login, unavailable actions, failure, retry, long names, hover, focus and reduced motion. The requester prioritized verification of dismissal and reopening in the actual Extension. The preview covered desktop, 768px and narrow hosts including a 360px viewport. The native card uses a fixed 360 CSS pixel width and the toolbar's fixed light palette, so Web theme switching and responsive Web navigation do not apply. The demo used sample data and a loopback receiver. Post-implementation hands-on acceptance remains separate.
