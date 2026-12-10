# Design

## Context

The first preview used a charcoal palette on sign-in, the saved-article list and eligible HTML reader views. The requester identified light surfaces within those flows and asked to put all appearance controls in Settings. Mobile uses native navigation and shared primitives, with separate HTML, Markdown and PDF rendering boundaries.

## Goals / Non-Goals

**Goals**

- Give iOS and Android a device-local Day, Night or Follow System preference, with Follow System as the default.
- Resolve the palette once at Mobile composition and share it across the active route, secondary surfaces, and app-owned embedded documents.
- Preserve list and reading position, document identity, annotation targets and comment threads across a palette change.

**Non-goals**

- Account synchronization, new screen layouts and changes to reading typography.
- Recoloring PDF page content, images, video and third-party embeds. Operating-system-owned surfaces use the platform presentation.

## Decisions

1. Store the selected appearance in the existing Mobile preference store and restore it at the existing startup boundary. Read the native appearance through the existing React Native runtime. Settings writes the device preference independently of account-scoped operations. A new device uses Follow System.
2. Provide the resolved palette at Mobile composition. Move app-owned navigation, system bar styling, shared UI and feature-specific colors onto the existing palette. Retain the source layout, interaction and light colors.
3. Apply palette changes at the renderer boundary. Recolor a mounted HTML reader and outline through presentation-only updates. Use the palette for app-owned agreement and notice content and for the controls around fixed-layout PDF and media. Preserve the actual article, outline or PDF document identity and native scroll owner.
4. Validate settings, system appearance changes, both embedded scroll owners, app-owned modal contrast and real-device launch. Install separately identified development previews with synthetic data.
5. Pass the resolved light or dark appearance when opening supported Slax Web documents. Use distinct prerendered, scriptless agreement URLs and forced Nuxt color mode on the hydrated deletion notice and subscription. Give the deletion notice a separate App route so the existing public route can remain prerendered. Keep browser preferences, purchase messages and the notice reading gate under their existing owners. Apply changes to an already open document in place. Deploy the Web entry points before distributing an App build that uses them.

6. Use native iOS text metrics for editable fields. Center single-line text and placeholders inside their existing field heights. Keep multiline text and placeholders top-aligned with their existing insets.
7. Place the existing About logo on a dark backplate in Night and preserve the light artwork and layout.
8. Recreate the iOS image view when an app icon switches between original artwork and a tinted template. Keep the native search field and its existing layout while centering the iOS placeholder. Order Reading appearance before Feedback and Delete whenever the control is available.

## Risks / Trade-offs

- Native status bar handling differs between platforms. Validate contrast on navigation, dialogs and appearance changes in the active scene.
- Scope the Web appearance handoff to the current top-level document at the expected URL. App-only paths and forced color mode keep the site's stored preference independent of Mobile appearance.
- The independent Reader typography change overlaps the Mobile bridge, document shell, and state tests. Regenerate embedded files after integrating both source changes and verify typography and palette changes independently and together.
