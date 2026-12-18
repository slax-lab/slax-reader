## ADDED Requirements

### Requirement: API requests identify the CLI

Every authenticated API request the CLI sends SHALL carry a `User-Agent` header of the form `reader-cli/<version>`, where `<version>` is the installed CLI package version, so the API can attribute the request to the CLI.

#### Scenario: Authenticated request carries the CLI agent

- **WHEN** the CLI sends an authenticated JSON request or a bookmark content request
- **THEN** the request carries `User-Agent: reader-cli/<version>` alongside `X-API-Key`
