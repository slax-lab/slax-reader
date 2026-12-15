# Web collection feed presentation

## MODIFIED Requirements

### Requirement: Personal inbox toolbar with subscribed avatars

Reader Web SHALL center visible desktop list-mode controls vertically against the subscribed avatar row when My Inbox is selected. The personal bookmarks toolbar SHALL display its existing update timestamp only when the current account's subscribed collection list has resolved to zero entries and the toolbar already qualifies to show it. List-mode controls and the source-filter label and clear action SHALL remain available under their existing rules.

#### Scenario: Return to My Inbox from a subscription

- **WHEN** a reader with subscribed collections returns to a populated My Inbox at a desktop width
- **THEN** the list-mode icons share the avatar row's vertical center
- **AND** the timestamp and its row are absent

#### Scenario: A source filter is active

- **WHEN** a source filter is active in My Inbox
- **THEN** the source-filter label and clear action remain usable, including at widths where the mode controls are hidden

#### Scenario: No subscribed collections

- **WHEN** the subscribed collection list has resolved to zero entries and the existing toolbar conditions allow an update timestamp
- **THEN** the toolbar displays the localized update timestamp in its usual position

#### Scenario: Subscription state is pending

- **WHEN** the bookmarks toolbar appears before the current account's subscribed collection list resolves
- **THEN** it keeps the update timestamp hidden until an empty result is confirmed

#### Scenario: No avatar strip

- **WHEN** there are no subscriptions or the reader is on another list surface
- **THEN** that surface keeps its existing toolbar layout
