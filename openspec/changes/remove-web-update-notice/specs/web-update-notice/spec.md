# Spec Delta

## REMOVED Requirements

### Requirement: Detect a newer published build

**Reason**: The Web app no longer needs build checks to drive a refresh prompt.
**Migration**: Stop scheduled and foreground checks. Readers can refresh through the browser.

### Requirement: Detect a version skew that breaks a load

**Reason**: The outdated-page notice was the only consumer of this classification.
**Migration**: Keep local-database recovery and error handling, and retain the navigation recovery described below.

### Requirement: Prompt the user to refresh

**Reason**: A reader could be prompted to refresh even after loading the latest build.
**Migration**: Remove the prompt and its actions without replacing them.

### Requirement: Respect a closed notice

**Reason**: Removing the prompt eliminates the dismissal state.
**Migration**: Discard page-local dismissal state when the document closes. No persisted data needs migration.

## MODIFIED Requirements

### Requirement: Do not reload silently for a new build

The Web app SHALL remain installable as a PWA. A deployment or a Service Worker update SHALL NOT refresh or reload the page, including when the worker installs, activates or takes control, or on the next successful in-app navigation. The Web app SHALL NOT show a version or update prompt or substitute another action for it. A navigation that cannot complete because its chunk failed to load MAY still reload to the requested page.

#### Scenario: A new Service Worker activates

- **WHEN** a new Service Worker activates and takes control of an open page, including one just refreshed onto the same build
- **THEN** the page keeps its in-memory state without a reload or update prompt

#### Scenario: Navigating after a deployment

- **WHEN** a deployment occurs and the next in-app navigation can load its destination
- **THEN** navigation completes without a full reload or update prompt

#### Scenario: A route chunk fails during navigation

- **WHEN** the destination cannot load because its route chunk failed
- **THEN** the app attempts a reload at the requested URL, including its query and fragment, without prompting the reader

#### Scenario: A load fails outside the current navigation

- **WHEN** a non-route chunk fails or local-database initialization receives an unusable script or WASM response
- **THEN** the app neither shows an update prompt nor triggers a route recovery reload for that failure
