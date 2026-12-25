## MODIFIED Requirements

### Requirement: Discover featured article carousel

Discover SHALL present the lead and up to three secondary articles in one shared lead layout, without a separate secondary row. For multiple stories the controls SHALL show only clickable position bars aligned with the left edge of the cover. Each bar SHALL retain its accessible position label. Hidden stories SHALL be inert. A single story SHALL have no rotation controls.

#### Scenario: Reading and resuming

- **WHEN** multiple stories are visible in the carousel and automatic playback is enabled
- **THEN** the active story advances every four seconds and wraps to the first
- **AND** hovering pauses rotation and leaving starts a fresh interval
- **AND** keyboard focus, an open collection panel and a hidden page suspend rotation

#### Scenario: Manual selection

- **WHEN** a reader selects a position
- **THEN** the corresponding story replaces the active story while the carousel height remains stable
- **AND** manual selection remains available when rotation is paused or reduced motion or e-ink mode is active

## ADDED Requirements

### Requirement: Discover collection card interactions

Discover SHALL keep each collection in its grid cell while indicating hover over the whole card and retaining an independent outlined pill action.

#### Scenario: Hover a collection

- **WHEN** a pointer enters a card, including its subscription control
- **THEN** the card scales to 102% and rises 2px with a deeper shadow, returning on exit without reflow
- **AND** reduced motion and e-ink disable the transform, e-ink suppresses shadows, and touch-only devices do not lift cards

#### Scenario: Toggle a subscription

- **WHEN** the action changes between Subscribe and Subscribed
- **THEN** both states use pill ends and retain the existing unsubscribe affordance without opening the collection

#### Scenario: Filter collections

- **WHEN** Discover displays the collection heading
- **THEN** the shared Web search field is vertically centered beside the heading and count, or fills its own row at 768px and below
- **AND** typing filters immediately and clearing restores all collections and input focus without using library history
