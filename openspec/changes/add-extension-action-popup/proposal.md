## Why

The toolbar action currently enters the save flow immediately. Users need an explicit save action, a short path to Inbox, and an indication that a save is readable or a subscription has new content.

## What Changes

- Open a browser-native action popup with Save current page, Open Inbox, and up to two clickable account notifications.
- Indicate unread account notifications with a coral dot on the toolbar icon alongside a brown outline check for the saved page.
- Reuse the existing save flow, collection unread rule, and PowerSync bridge. Show one notification of each kind when both kinds are available. Clear readable save reminders when the main Inbox is shown.
- Show each reminder on one line with its subject followed by a short status in a compact warm group.
- Use the Web's warm paper and accent roles in this popup through Extension-owned styles. Keep the existing Extension surfaces and PDF guidance profiles.
- Store save reminder dismissals and the Inbox checkpoint in the current browser. Reuse the existing subscription cursor and upload path. No database migration or new HTTP endpoint is required.

## Capabilities

- add `extension-action-popup`: explicit toolbar actions and derived account notifications.

## Impact

Extension action, save dispatch, session and bridge; Web Inbox and local collection queries; existing API subscriber cursor persistence. Native popup behavior, PDF entry, authentication and live local synchronization require browser verification.

The requester approved the implementation proposal in conversation on 2026-11-26 and chose to review the implemented popup directly.

On 2026-11-27 the requester approved the mixed two-slot selection and the single-line notification format with middle truncation.

On 2026-11-27 the requester reviewed the 320 CSS pixel Chromium design previews for the native rectangular frame, including the plain, grouped, and bordered notification treatments. They approved implementing the divider preview: a standalone terracotta Save button at the top, notification rows on the paper surface with subtle separators, and secondary Inbox navigation at the bottom. The preview covered English and Chinese label space, the default state and an inset notification hover. The requester asked to review the working implementation.

Later on 2026-11-27, the requester reviewed the grouped layout in the native 320 CSS pixel Chromium light popup and approved implementing the refined preview. In response to their feedback, Save stays at the top, the two default and hover-previewed notification rows share one light card, and the Inbox icon, label, and external arrow are centered as a group in the bottom bar. The requester asked to review the implemented layout.

The requester then asked to restore direct sign-in from the toolbar when signed out and use the same sign-in flow for actions from an already-open popup after session expiry or an interactive authorization failure. They also requested an edge-to-edge Inbox control, more space between notification rows, and a visible notification marker.

The requester asked to hide the notification section when it has no rows and keep ordinary page-save feedback in the toolbar popup. Save uses the existing three-dot animation during submission, shows an acknowledged state with a completion icon, and enables the reader action only when the current bookmark is readable.

The requester asked to lighten the popup background to match the Web Inbox in light mode.

The requester asked for a visibly inactive treatment for the saving and saved states. The loading dots match the muted label and sit directly on the paper surface. The saved label and completion icon use the primary action's accent on the same paper surface.

The requester asked for a short fade when saving becomes saved and when saved becomes readable.

On 2026-12-03 the requester approved replacing the dedicated popup port with an account-verified session snapshot and single request messages. The revised implementation reuses the existing PowerSync status and table-change events, retains the Web-confirmed Inbox checkpoint and its dismissal rules, and checks that a save is handled once after collector reinjection.

On 2026-12-04 the requester approved implementing the refined 320 CSS pixel notification preview. The heading and rows share one warm group. Both notification types show their titles and statuses separately, with two title lines available and middle truncation for longer subjects.

After trying the Chromium preview, the requester asked to remove the visible heading and the in-popup unread markers, give each subject and status one line with end ellipsis, and replace the green toolbar badge with a brown outline check. Focus outside the native popup closes it. Analytics will be planned separately.

The requester then specified one shared line for the subject and its short status. The status stays fully visible, and long subjects keep their start and end with an ellipsis in the middle.

The requester asked to separate the top save action from the lower navigation area, shorten the notification group to between one half and two thirds of its previous height, and remove the arrow beside Inbox.

The requester approved one light, warm surface for the notifications and Inbox below the divider. Keep the notification inset, row separators, and existing heights. The centered Inbox action remains full width, and navigation keeps its current destinations. The top save action is 52 CSS pixels high.

The requester then approved opening a subscription reminder in the matching Inbox collection with a one-time `sub_code` query. Once Inbox selects the collection, it removes the query without adding a history entry. Subsequent collection switches use the existing Inbox behavior.

On 2026-12-04, the requester chose to keep the primary area and divider on the current bookmark's reader page. When View details would reopen the same bookmark, the area displays the disabled Already Collected label in the Collected style. The toolbar saved check stays visible. A processed save reminder opens the main Inbox. Subscription reminders continue to select the matching subscribed collection.

The requester reported a brief Save current page button before Already Collected appeared on first open. The primary area now keeps its 52 CSS pixel slot empty until the bookmark state is known. Notifications and Inbox remain available while the lookup runs.

On 2026-12-04, the requester asked to use the signed-in Web home route for Popup links to Inbox ahead of retiring the legacy `/bookmarks` path.

On 2026-12-07, Yaojunchang approved implementing the [Q8 tracking plan](https://github.com/slax-lab/slax-reader-event-tracking/pull/4) in a follow-up. Measure signed-in Popup views and clicks on its four registered controls with the first-party product events. Use existing server-side save receipts for the version comparison.

The requester approved clearing the toolbar dot when the Popup actually opens. New subscription content and newly readable saves still light it, including reminders beyond the two visible slots.

On 2026-12-07, the requester asked to use Saving after Save current page in English, improve feedback for pages rejected by the save policy, and investigate reports of stationary loading dots.

The requester approved using Saved and Already saved in the toolbar Popup, simplifying the lookup retry label, and giving an ordinary save failure its own prompt. Notification wording and the loading dots retain their existing behavior.

The requester noted that blocked pages such as the Reader homepage may have no underlying article. Use a short unsupported-page message for all policy rejections.

On 2026-12-08, the requester limited the toolbar dot to unread updates from subscribed collections. Completed saves continue to appear in the Popup.

On 2026-12-10 the requester approved the [pinned toolbar popup design](https://402flake.com/projects/45438cf5-b78e-4259-a6fc-2a343f7f29f7/boards/8a244d91-6336-4a61-9bf7-ee3f5130242e/85229262-E637-43B0-A07E-1FC7E9E1DC02?rev=91c17cc2-63af-46d5-bdb7-4e7f83f04634) with a single reminder. The selected surface is layer 0:36 in the plugin panel. A page title and two actions share a white card, with the highest-ranked eligible reminder below it.

On 2026-12-10 the requester specified the colorful Border Beam variant from their reviewed button prototype for the toolbar save action while it is submitting.

The requester specified a white trailing chevron, matching the Inbox chevron's shape, for the readable View details action.
