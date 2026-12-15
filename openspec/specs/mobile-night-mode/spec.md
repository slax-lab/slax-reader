# mobile-night-mode Specification

## Purpose
Apply a consistent device-local appearance across Slax Reader Mobile.

## Requirements

### Requirement: Mobile appearance is configured in Settings

Slax Reader on iOS and Android SHALL expose Day, Night and Follow System in Settings as the single app-owned appearance selector. Follow System SHALL be active by default. An explicit selection SHALL persist on the device across sign-in, sign-out and relaunch.

#### Scenario: First launch follows the device

- **WHEN** a reader starts the app with no saved appearance selection
- **THEN** app-owned UI uses the device's current light or dark appearance
- **AND** follows subsequent system appearance changes.

#### Scenario: Choose an explicit palette

- **WHEN** a reader selects Day or Night in Settings
- **THEN** app-owned UI uses the selected palette across route transitions and relaunch
- **AND** selecting Follow System resumes use of the device appearance.

### Requirement: App-owned Mobile surfaces use the same resolved palette

Mobile navigation, settings, authentication, app-owned documents, Library, RSS, Search, Reader controls, Outline, Tags, comments and secondary Mobile screens SHALL use the resolved light or night palette. Fixed-layout PDF content, images, video, third-party embeds and operating-system-owned UI SHALL follow their original presentation.

#### Scenario: A reader opens app dialogs and embedded content in night mode

- **WHEN** Night is selected or Follow System resolves to night
- **THEN** app-owned navigation, dialogs, settings and Reader components use appropriate surface and foreground contrast
- **AND** PDF controls and notes use the palette while the page itself retains its original rendering.

#### Scenario: A reader opens a Slax Web document inside the app

- **WHEN** the reader opens terms, privacy, the account-deletion notice or subscription in the app
- **THEN** the Web document uses the resolved Mobile day or night appearance from its first render using the Web palette
- **AND** the Web browser's stored appearance, including e-ink, remains independent.

#### Scenario: Appearance changes while a Slax Web document is open

- **WHEN** the resolved Mobile appearance changes while one of these documents is open
- **THEN** the document updates its palette in place and preserves its scroll position
- **AND** the account-deletion notice retains its reading progress and the subscription retains its purchase flow.

### Requirement: Palette changes preserve reading context

A palette change SHALL preserve list and article position, mounted HTML and Outline document identity, existing annotation ranges and comment targets.

#### Scenario: The system changes while an article is open

- **WHEN** the reader is following the system and the device appearance changes during an article or outline
- **THEN** the active document changes palette at the same visible passage
- **AND** the same cross-paragraph highlight continues to open the same comment thread.
