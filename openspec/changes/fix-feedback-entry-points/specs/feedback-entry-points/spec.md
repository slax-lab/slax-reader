# Spec Delta

## Purpose

Classify feedback by whether it concerns a specific bookmark so valid reports are accepted without losing article context.

## ADDED Requirements

### Requirement: General Web feedback requires no bookmark

Web SHALL submit general feedback from settings and onboarding with `entry_point: inbox` and no bookmark identifier.

#### Scenario: Settings feedback
- **WHEN** a signed-in user submits valid feedback from the User page
- **THEN** the request uses `inbox` without a bookmark and the form closes on success

#### Scenario: Onboarding feedback
- **WHEN** a signed-in user submits valid feedback from onboarding
- **THEN** the request uses `inbox` without a bookmark and the form closes on success

### Requirement: Mobile reader reports retain bookmark context

Mobile SHALL submit feedback from the reader document and toolbar with `entry_point: bookmark_detail` and the current bookmark UUID and available target URL.

#### Scenario: Reader document requests feedback
- **WHEN** a reader opens feedback through a document feedback event and submits a valid report
- **THEN** the submitted report identifies the same bookmark and entry point as feedback from the reader toolbar, with or without a diagnostic attachment
