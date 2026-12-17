# extension-save-after-sign-in Specification

## Purpose
Complete an Extension HTML page collection after the user signs in without making the user start the save again.

## Requirements

### Requirement: The Extension resumes an interrupted collection in its original tab

The Extension SHALL retain one recent HTML collection interrupted by sign-in and SHALL resume the existing save once for the original page when a valid session becomes available.

#### Scenario: The original page remains available

- **WHEN** a user starts collecting an HTML page while signed out and completes sign-in within ten minutes
- **AND** the original tab still shows the same URL
- **THEN** the Extension resumes that collection once and presents the existing collection feedback in the original tab
- **AND** a refresh of the original page at the same URL does not cancel the collection

#### Scenario: The user leaves the original page or cancels sign-in

- **WHEN** the original tab closes or navigates to a different URL, the sign-in tab closes before authentication, the open sign-in tab is on an unrelated website when an independent sign-in occurs, or the pending collection expires
- **THEN** the Extension discards the pending collection.
