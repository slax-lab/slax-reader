# web-library-search Specification

## Purpose
Search the Web library from narrow page widths, keep results attached to the active query and keep recent searches private to the active account.

## Requirements

### Requirement: Expose library search at narrow widths

The Web experience SHALL expose a labeled compact search action at the narrow breakpoint and reuse the existing search input and results flow.

#### Scenario: Phone browser

- **WHEN** a reader opens the Web library at 390px, activates Search and submits a keyword
- **THEN** the input takes focus and the matching results are visible without horizontal scrolling

#### Scenario: Breakpoint and keyboard

- **WHEN** the reader navigates with a keyboard at 320px, 860px and just above the breakpoint
- **THEN** one search entry is reachable, it has an accessible name, and dismissal restores usable focus

#### Scenario: Embedded view

- **WHEN** the Web library is displayed in an App browser and the on-screen keyboard opens
- **THEN** the query and submit or return action remain usable

#### Scenario: Compact search toolbar

- **WHEN** the compact library search opens
- **THEN** the input has visible space above and below it and its field boundary is distinct from the dismissal and submit actions in light, dark and e-ink themes

### Requirement: Keep search results attached to the active query

The Web experience SHALL keep rows, count, loading and errors tied to the latest search. Provide an in-place retry for the current input.

#### Scenario: Reordered success

- **WHEN** Rust starts before JavaScript but resolves after JavaScript succeeds
- **THEN** the heading, count and rows continue to describe JavaScript

#### Scenario: Latest search fails

- **WHEN** Images fails after a successful Rust search
- **THEN** the Images input remains editable, Rust rows and count disappear, and retry runs Images

#### Scenario: Stale failure and empty success

- **WHEN** an earlier request fails after a later search successfully returns zero matches
- **THEN** the empty state belongs to the latest search and no stale error or spinner replaces it

### Requirement: Keep recent searches private to the active account

The Web experience SHALL restore history for the verified current account and clear the visible list immediately on identity changes.

#### Scenario: Shared browser

- **WHEN** account A searches for a term, signs out and account B focuses an empty search box
- **THEN** B sees none of A's terms

#### Scenario: Switch back and clear

- **WHEN** A signs back in, clears recent searches and later returns to the same browser
- **THEN** A's saved terms are gone and B's history is unchanged

#### Scenario: Legacy profile

- **WHEN** a profile has only the old unscoped history key when first used after the change
- **THEN** its terms are not assigned to any account or shown while identity is unresolved
