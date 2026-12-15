## MODIFIED Requirements

### Requirement: Localized save-state presentation

The public reader SHALL explain that saving lets the reader return to the article later. Submission and background copying SHALL have visible in-place progress. Only confirmed successful publication SHALL produce the localized saved state. A newly observed completion after the reader's action SHALL show a success confirmation. The desktop Saved state SHALL retain the current page and reading position and remain outside keyboard tab navigation.

#### Scenario: Reader has not saved the source

- **WHEN** a non-owner is eligible and ready to save
- **THEN** the desktop header offers “Save for later” or “稍后再读” and the mobile card explains how to return to the article next to “Save” or “稍后再读”

#### Scenario: Save is admitted or already persisted

- **WHEN** admission completes and copying is still pending
- **THEN** the action stays busy and prevents duplicate saves while the reader can continue reading
- **WHEN** viewer-specific status confirms successful publication after the reader's action
- **THEN** the desktop header shows a noninteractive Saved state with the inbox checkmark, and the mobile card provides a text-only confirmation
- **WHEN** an already-saved source is revisited
- **THEN** a compact saved indicator appears without replaying the prompt or completion animation. On desktop, pointer and keyboard input leave the reader on the current page

#### Scenario: Desktop email toast

- **WHEN** the current save is confirmed and its admission scheduled a receipt
- **THEN** a brief email toast appears below the desktop Saved state, or the mobile confirmation adds the email line, using the current account’s cached email or generic fallback copy
- **WHEN** the desktop email toast expires or the reader hovers over Saved
- **THEN** the desktop header shows the passive Saved state without a destination tooltip

#### Scenario: Mobile confirmation expires

- **WHEN** the mobile save succeeds
- **THEN** the text-only confirmation fits its contents within the viewport, including long email addresses that need to wrap
- **WHEN** the confirmation has been shown for six seconds
- **THEN** it slides down and fades away, freeing the bottom area. In e-ink and reduced-motion modes it disappears without visible animation. If it still holds keyboard focus, focus moves to the saved header status without scrolling

#### Scenario: Request is in flight or fails

- **WHEN** a request is in flight
- **THEN** the action immediately shows localized progress and blocks duplicate activation
- **WHEN** admission or background copying fails
- **THEN** the reader sees an actionable failure in context and may explicitly retry
- **WHEN** a status check temporarily fails after admission
- **THEN** the page retains the accepted processing state and can reconcile it without resubmitting the copy

#### Scenario: Desktop help and email toast

- **WHEN** the desktop saved button is hovered or focused
- **THEN** a tooltip below the button identifies the saved-articles destination
- **WHEN** the current save is confirmed and its admission scheduled a receipt
- **THEN** a brief email toast replaces the desktop tooltip, or the mobile confirmation adds the email line, using the current account’s cached email or generic fallback copy
- **WHEN** the desktop email toast expires
- **THEN** the saved button still offers its hover and focus help
