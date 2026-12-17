# mobile-action-accessibility Specification

## Purpose
Let screen-reader users identify the action performed by the Mobile Library add control and the Reader toolbar menu control.

## Requirements

### Requirement: Library and Reader controls have localized action names

The Library add button SHALL use the localized name of the Add content dialog. The Reader More button SHALL use a localized name identifying the More actions menu. The Share action SHALL keep its own localized name.

#### Scenario: Library add button is focused

- **WHEN** a screen reader focuses the Library add button in English or Chinese
- **THEN** it announces the localized name of the Add content dialog

#### Scenario: Reader More button is focused

- **WHEN** a screen reader focuses the Reader More button in English or Chinese
- **THEN** it announces the localized name of the actions menu
- **AND** activating it opens the same Reader menu
