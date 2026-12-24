# Extension Privacy Disclosure Delta

## Purpose

Tell readers how the Chrome Extension handles their data and make the Chrome Web Store disclosures reflect the package submitted for review.

## ADDED Requirements

### Requirement: Public Extension data handling disclosure

The public Reader privacy policy SHALL provide an Extension section in English and Simplified Chinese. It SHALL describe the data handled, its collection triggers and purposes, browser and server storage, retention and deletion, and the parties that receive each category. The published policy SHALL include the Chrome Web Store Limited Use statement.

#### Scenario: Read the policy before installation

- **WHEN** a reader opens the store privacy-policy link while signed out
- **THEN** the Reader policy loads over HTTPS and the Extension section is readable without an account

#### Scenario: Compare the policy with the shipped data flows

- **WHEN** a reader checks how the Extension handles sign-in, background bookmark status, webpage and PDF saves, reading assistance and annotations, sharing, and telemetry
- **THEN** the policy describes the data and trigger for each applicable flow, distinguishes local handling from transmission, and identifies the recipients and retention or deletion rules for the transmitted data

### Requirement: Store disclosures match the submitted package

The Chrome Web Store listing and Privacy practices settings SHALL describe the package's single purpose, its relevant data use before installation, each manifest permission requiring justification, the data categories collected, and the applicable Limited Use certifications. The Privacy policy field SHALL link to the public Reader policy.

#### Scenario: Inspect the completed store draft

- **WHEN** a reviewer compares the saved draft, live policy, and candidate ZIP
- **THEN** the permission justifications match the candidate manifest, the data categories match the verified flows, and the listing explains any use of browsing activity for user-facing features that depend on it
