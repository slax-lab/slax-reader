# ios-subscription-paywall-copy Specification

## Purpose
Clarify which advertised Pro feature is currently available on Web and planned for Mobile on the iOS purchase screen.

## Requirements

### Requirement: The iOS paywall identifies AI chat availability

The iOS paywall SHALL present the platform availability note for interactive AI chat below the benefits list.

#### Scenario: A user without paid Pro opens the iOS paywall

- **WHEN** the iOS paywall displays Pro benefits
- **THEN** the note reads “💡 Interactive AI chat is available on the web and coming to mobile soon.”
- **AND** the paywall displays the existing benefits list and applicable purchase terms.
