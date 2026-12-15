# web-new-account-language Specification

## Purpose
Keep the Web interface in the language from which the user started to create an account.

## Requirements

### Requirement: Web account creation uses the sign-in flow language

A new Web account SHALL use the supported initiating page language for its saved UI preference. If that language is unavailable, the service SHALL use a supported browser language or English.

#### Scenario: A new user starts on a Chinese share page

- **WHEN** a new user starts Web registration from a Chinese page and the browser prefers English
- **THEN** the new account's interface preference is Chinese
- **AND** the Web interface uses that preference after sign-in.

#### Scenario: An existing user signs in

- **WHEN** the initiating page has a different language from the stored account preference
- **THEN** the sign-in operation retains the saved account language.
