## 1. Implementation

- [x] Add the browser action popup and delegate save and Inbox navigation to existing entry points.
- [x] Reuse the local bookmark and subscription data through the existing bridge.
- [x] Persist the browser-local Inbox checkpoint and save dismissals, and route notification clicks.
- [x] Preserve subscription unread cursor progress through the existing sync write.
- [x] Add and verify the toolbar unread dot on the shared notification result.
- [x] Use mixed notification selection and verify the single-line quoted subjects and trailing dots.
- [x] Apply the compact menu styling and verify its divider, row highlights and notification copy in Chromium.
- [x] Verify the side-by-side toolbar actions, complete localized labels, and inset hover styling in Chromium, and capture both preview states.
- [x] Apply the approved divider layout and verify native Chromium default, notification hover, localized copy, and navigation.
- [x] Implement the approved notification card and centered Inbox footer, then verify the native Chromium popup and refresh its preview.
- [x] Restore direct and interactive sign-in for the toolbar popup, and verify full-width Inbox hover, separated notifications, and the notification marker.
- [x] Align the notification heading, match divider spacing to the card padding, and capture the native popup after a save becomes readable.
- [x] Group the bell and label above the notification card and verify the section hierarchy and vertical spacing in Chromium.
- [x] Hide empty notifications and implement the saving, acknowledged, and reader button states for toolbar webpage saves.
- [x] Verify the save sequence, reopening before processing, and reader navigation in Chromium, and update the preview.
- [x] Match the Web Inbox light background, preserve notification grouping, and verify the palette in Chromium.
- [x] Give the saving and saved states a non-interactive appearance and verify all four save states in Chromium.
- [x] Match the loading dots to the saving label, apply the primary accent to the saved label and icon, and refresh the Chromium preview.
- [x] Fade the two forward save transitions, verify reduced motion, and refresh the interactive Chromium preview.
- [x] Replace the popup port with an account-verified session snapshot and reuse existing refresh signals.
- [x] Verify that reinjecting the collector leaves one save handler.
- [x] Group the notification heading and rows, and measure subjects against two lines above the full localized status.
- [x] Show the compact notification rows and compose the brown saved-page check with the toolbar unread dot.
- [x] Fit each subject and its short status on a shared line with a middle ellipsis for long subjects.
- [x] Group the compact notifications and Inbox below the save separator and verify the native popup layout.
- [x] Open subscription reminders in the matching Inbox collection and consume the one-time query without changing the existing reminder cutoff.
- [x] Show the disabled Already saved state on the bookmark's own reader page and route completed save reminders to the main Inbox.
- [x] Reserve the primary action slot while the initial bookmark state is unresolved.

## 2. Verification

- [x] Verify behavior and focus states in a running browser, run relevant automated checks, and record evidence.
- [x] Complete scope and edge-case reviews.
- [x] Record human hands-on acceptance before opening a pull request.
- [x] Exercise and review the session transport and collector lifecycle changes.
- [x] Verify the grouped layout, title fitting, and notification interactions in the native Chromium popup.
- [x] Verify single-line truncation, native outside-click dismissal, and independent toolbar icon markers.
- [x] Record the requester's hands-on acceptance of the subscription notification's Inbox destination before submitting the follow-up.

## 3. Single-reminder toolbar redesign

- [x] Implement the pinned page card and single-reminder selection.
- [x] Compare the rendered popup with the pinned landmarks and exercise its controls.
- [x] Apply the reviewed colorful Border Beam to the pending save state.
- [x] Verify the beam lifecycle and reduced-motion presentation in the native popup.
- [x] Use a trailing white Inbox-style chevron on View details and verify reader navigation.
- [x] Record hands-on acceptance of the redesigned popup before opening the pull request.
