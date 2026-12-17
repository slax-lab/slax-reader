# Spec Delta

## MODIFIED Requirements

### Requirement: Comments retain threading and permissions

The reader SHALL preserve quoted excerpts, profiles/timestamps, threaded replies, expansion, own-comment deletion confirmation, reply prefixes, keyboard/focus handling, discard confirmation, copy/line actions, nonempty validation, and the existing 1500-character limit. Shared collection permissions SHALL govern mark visibility, profile display, and creation/deletion independently of personal-bookmark permissions.

Mobile SHALL display the creation instant of comments and replies in the device's local time zone. An explicit timestamp offset SHALL determine that instant. A supported stored UTC timestamp without a zone SHALL be interpreted as UTC.

When profiles are visible, Mobile SHALL use the author's public nickname if available and otherwise show a localized label that distinguishes the current user from other readers. The same author labeling SHALL apply in the comment list and reply composer.

#### Scenario: A user replies to a shared-collection comment
- **WHEN** the source permissions allow that reply
- **THEN** the reply attaches to the correct thread and author context
- **AND** a denied action remains unavailable even when a panel is already open

#### Scenario: A synchronized timestamp omits its UTC zone
- **WHEN** a Mobile user views an HTML or PDF comment or reply whose stored UTC timestamp has no zone
- **THEN** its displayed local time matches that of an equivalent timestamp carrying an explicit UTC zone or offset

#### Scenario: A local comment synchronizes
- **WHEN** synchronization replaces a locally created comment or reply with the same creation instant in a supported stored format
- **THEN** the displayed time stays the same in the current device time zone

#### Scenario: A reader's nickname is missing
- **WHEN** a Mobile user views or replies to a comment with a missing nickname and the source allows profiles
- **THEN** the current user's own comment is labeled as their own and another author's comment receives the generic reader label
- **AND** the label is independent of account contact details

#### Scenario: A shared collection hides profiles
- **WHEN** the Mobile comment panel has a reply target and the source hides profiles
- **THEN** the row and the reply composer omit author identity
- **AND** the reply still targets the same comment when the source allows replying
