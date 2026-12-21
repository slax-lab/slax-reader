## Purpose

Defines how Reader Web presents the control that shows a reader's subscription to a collection and lets them unsubscribe, so it stays stable and usable on every collection surface.

## ADDED Requirements

### Requirement: Revealing unsubscribe does not move the control

When a subscribed reader hovers or keyboard-focuses the subscribed control, Reader Web SHALL reveal the unsubscribe affordance without changing the size or position of surrounding page content that would move the control away from the pointer. The control's revealed or collapsed state SHALL depend only on whether the pointer or focus is on it, and SHALL NOT toggle while the pointer is held still over it.

#### Scenario: Hover on the collection page

- **WHEN** a subscribed reader moves the pointer onto the subscribed control on a public collection page with a title that wraps across lines at desktop width, and holds it still
- **THEN** the unsubscribe affordance is revealed once and stays revealed
- **AND** the collection title, description, and stats do not re-wrap or move

#### Scenario: Hover at narrow width

- **WHEN** a subscribed reader hovers the control at a narrow viewport where actions sit below the collection copy
- **THEN** the revealed state is stable and the control stays under the pointer

#### Scenario: Hover on Discover

- **WHEN** a subscribed reader hovers a subscribed control on Discover
- **THEN** the revealed state is stable and does not shift neighboring content under the pointer

#### Scenario: Keyboard focus

- **WHEN** a subscribed reader focuses the control with the keyboard
- **THEN** the unsubscribe affordance is revealed and activating the control unsubscribes as before
