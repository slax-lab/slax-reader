# Web settings sections

## ADDED Requirements

### Requirement: Settings entries appear once in their designated section

The signed-in Web settings page SHALL place Subscription preferences under Account and Skills + CLI, API Key, and Third-party binding under Connections. The Account and Connections section links SHALL lead to their respective groups.

#### Scenario: Open signed-in settings

- **WHEN** a signed-in user opens Web settings
- **THEN** Subscription preferences appears once in Account
- **AND** Skills + CLI, API Key, and Third-party binding each appear once in Connections.

#### Scenario: Open a section directly

- **WHEN** a signed-in user opens `/user#account` or `/user#connections`
- **THEN** settings selects and navigates to the requested section and shows that section's own entries.
