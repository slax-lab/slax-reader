# Proposal

## Why

Readers need consistent Mobile appearance across sign-in, browsing, reading and account settings. Feedback from the three-screen preview identified light panels in the same flows and asked for a single appearance setting that defaults to the device appearance.

## What Changes

- Add an Appearance setting to Mobile Settings with Day, Night and Follow System. New installations use Follow System. The preference stays on each device and survives sign-in, sign-out and relaunch.
- Apply the resolved palette across Mobile-owned screens, navigation, inputs, dialogs and embedded documents. Cover agreement and privacy documents, search and filters, Settings and its account flows, Library and RSS, reader outline and tags, annotations, PDF controls and app-owned secondary screens.
- Match the resolved Mobile appearance on the embedded Slax Web agreements, account deletion notice and subscription. Give the About logo the approved dark backplate.
- Restore original iOS icon colors after leaving Night, center the iPhone search placeholder vertically, and place Reading appearance before Feedback and Delete in the Reader menu.
- Align editable iOS text metrics: center single-line text and placeholders inside their existing field heights, and keep multiline editors and placeholders top-aligned with their existing insets.
- Preserve list and article positions when the palette changes. Existing highlights and comments continue to resolve against the same document text.
- Validate and install separate development previews on the requester's connected Android and iPhone. The previews use the same application screens and synthetic reading data.

## Preview Approval

On December 2, 2026, the requester approved the warm charcoal palette shown on sign-in, HTML article detail and Library. The first preview supported manual night mode on those screens, and the requester asked to install it on both connected devices. The requester then confirmed the revised app-wide scope, the Settings-only selector with Day, Night and Follow System, and Follow System as the default. The previews used Mobile 1.0.36 (811) by request.

The requester then approved implementing the Web appearance handoff and the previewed About logo treatment.

On December 3, 2026, the requester asked to increment the Mobile version for PR #773. The PR targets 1.0.37 (812).

## Non-goals

- Account synchronization of appearance.
- Recoloring rendered PDF pages, images, video, third-party frames or operating-system-owned UI.
- Publishing a store build or changing reading font and size behavior.

## Capabilities

### New Capabilities

- `mobile-night-mode` describes Mobile appearance choices, system following, app-wide coverage and reading continuity.

### Modified Capabilities

- `mobile-visual-parity` extends the Mobile profile with the approved night treatment for app-owned surfaces.

## Impact

The change touches the Mobile preference and app composition boundaries, native appearance configuration, shared components, feature-owned layouts and embedded documents. The Mobile profile in `DESIGN.md` defines the palette behavior. The typography change in PR #766 has overlapping Mobile Reader sources and an independent OpenSpec capability. Both Reader behaviors need shared verification when the branches are integrated.
