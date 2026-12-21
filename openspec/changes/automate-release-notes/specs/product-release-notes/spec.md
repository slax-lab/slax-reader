# Spec Delta

## Purpose

Produce accurate, short end-user release notes for the slax.com changelog and the app stores from merged pull requests, with code-enforced rules and human approval before public site publication.

## ADDED Requirements

### Requirement: Release ranges come from published state, not from the model

The generator SHALL derive each list's pull requests from repository history: site sections from the newest slax-home entry of each platform to the production commit, and app notes from the build live on the App Store to the `dev` commit that produced the build. A pull request SHALL be assigned to a platform by the files it changes. Promotion, sync-back, and documentation-only merges SHALL be excluded. The model SHALL NOT choose the range.

#### Scenario: Extension release on main

- **WHEN** the Browser Extension version on `main` is higher than the newest Extensions entry on slax-home
- **THEN** the Extensions section covers the extension pull requests between that published version's tag and the production commit

#### Scenario: Nothing new for a platform

- **WHEN** a platform has no pull requests after its published baseline
- **THEN** no section or file is produced for it

### Requirement: Notes follow fixed selection and wording rules

Generated site files SHALL record the slax-reader commit they cover, and the next run SHALL start from that commit; entries without it SHALL be mapped through their version label. Each list SHALL contain at most four feature items, at most one experience item, and at most one fix item per platform, ordered features first. Polish SHALL merge into the experience item and bug fixes into one generic fix item unless a fix was widespread and visible. Internal, infrastructure, telemetry, Labs-only, and test-page changes SHALL be omitted, and an empty list SHALL be allowed. Every item SHALL cite the pull requests it comes from, and every pull request SHALL be cited or listed as excluded.

#### Scenario: Several fixes and a layout polish

- **WHEN** a release contains six bug fixes and two layout changes
- **THEN** the list contains one generic fix item and one experience item for them

### Requirement: Terminology and style are enforced by validation

Output SHALL be rejected and returned to the model with the specific errors when it uses "Reader" or "阅读器" for a location, a non-canonical product term, colloquial particles, exclamation or question marks, a semicolon joining sentences, more than one Chinese comma, a site item naming its own platform, an unknown source, a key not present in the cited pull requests, a key without its other-platform equivalent named by the cited requirements, a feature item not starting with "新增" or "支持", or a length over the limit. Canonical terms SHALL include Slax Reader, Inbox, AI Chat, App, Passkey, 合集 / Collection, 收藏 / save, and the localized Browser Extension names used on slax.com. Prompts SHALL contain only general rules and fictional examples. After the allowed attempts the run SHALL fail without publishing.

#### Scenario: Location called Reader

- **WHEN** the model writes "阅读器支持调整正文字号"
- **THEN** the item is returned with an error and rewritten before publication

#### Scenario: Validation keeps failing

- **WHEN** output still fails validation after the allowed attempts
- **THEN** nothing is published and the run reports the remaining errors

### Requirement: Clarity is reviewed from an end user's point of view

After copy editing, a separate review SHALL judge each item without the pull requests as an ordinary user would. Items judged unclear SHALL be rewritten with the reviewer's reason; items still unclear after two review rounds SHALL be published only as drafts listed for human review.

#### Scenario: Flow narration

- **WHEN** an item narrates a flow instead of naming what the user gets
- **THEN** the review marks it unclear and it is rewritten

### Requirement: Site entries follow the slax-home changelog layout and need team approval

Site output SHALL be formal, without the App opener or closers, written in all 11 slax-home locales with the same items, and laid out as one Markdown file per platform section with `version`, `date`, and `platforms` frontmatter: Extensions labeled with the extension version, App files labeled with the app version and split into shared, iOS-only, and Android-only files, and Web labeled with the app version when the App section exists, otherwise with the extension version. A section whose only item is the generic fix line SHALL NOT be published. When a file with the same name already exists on the open pull request branch or on slax-home `main`, new lines SHALL be added to it and existing lines, including human edits, SHALL be kept. When a slax-home token is configured, the run SHALL add the files to a single open slax-home pull request (creating it when none is open), list the source pull requests in its body, and request review from the `reader-core` team unless other reviewers are configured; a failed review request SHALL NOT fail the run. Without a token it SHALL only publish the files as an artifact. It SHALL never merge.

#### Scenario: An unmerged changelog pull request exists

- **WHEN** a new production release arrives while the previous changelog pull request is still open
- **THEN** the new files are committed to that pull request and the already-proposed changes are not repeated

### Requirement: App notes are separate for iOS and Android

Each app item SHALL carry the platforms it applies to. A feature item from shared code SHALL cover both platforms unless the pull request states the capability exists on one platform; experience and fix items may name one platform for a platform-specific detail. The App Store text SHALL contain only iOS items and the Google Play text only Android items. The Google Play text SHALL open with `Ciallo～(∠・ω< )⌒☆`; the App Store text SHALL open with `Ciallo～(∠・ω＜ )⌒`, because App Store Connect rejects `☆`, `★`, `✧`, and `<`, and App Store text containing such characters SHALL fail the run. Each closes with its fixed line ("吃了碗南宁老友粉" for iOS, "吃了碗柳州螺蛳粉" for Android, with fixed translations). Google Play text SHALL stay within 500 characters per locale and App Store text within 4,000.

#### Scenario: iOS-only capability

- **WHEN** a capability is described only for iOS and changes only iOS native files
- **THEN** it appears in the App Store text and not in the Google Play text

#### Scenario: Google Play limit exceeded

- **WHEN** a locale's Google Play text exceeds 500 characters
- **THEN** that locale's items are shortened, and the run fails if they still exceed the limit

### Requirement: Main prepares the App Store version without submitting it

When a push to `main` changes the Mobile build number, or a maintainer runs the workflow manually with the App Store option, for a build that is newer than the live App Store build and valid in TestFlight, the workflow SHALL generate the App notes for that build, create or update the editable App Store version for its marketing version through EAS Metadata, and write the iOS text of the matching locale into the release notes of every existing App Store localization that has a generated locale, changing no other field it pulled; localizations without a generated locale SHALL keep their release notes and be listed in the run summary. It SHALL attach that build to the version using the App Store Connect API key stored in EAS for submissions; when that fails, the run SHALL continue and its summary SHALL ask for manual build selection. Using the Google Play service account stored in EAS, it SHALL also create a draft release on the production track for that version code once it is on the internal track, with the Android text of the matching locale as release notes for each listing language that has a generated locale, keeping live and staged releases and replacing an earlier draft; a failure SHALL leave the release to a human and be reported in the summary. It SHALL NOT submit the App Store version for review or send the Google Play release for review.

#### Scenario: Promotion with a new Mobile build

- **WHEN** a promotion to `main` raises the Mobile build number to a valid TestFlight build newer than the live build
- **THEN** the App Store version exists with generated release notes and the build attached
- **AND** a Google Play draft production release with generated release notes references the build
- **AND** nothing is submitted or sent for review

#### Scenario: Build not ready or no Mobile change

- **WHEN** the push does not change the Mobile build number, or the build is not yet valid in TestFlight
- **THEN** no App Store metadata is written
- **AND** a manual run with the App Store option can prepare the version once the build is valid
