# Extension Release Delta

## ADDED Requirements

### Requirement: Production Chrome packages request minimum permissions

The production Chrome package SHALL request only the API permissions and origin scopes needed by its shipped features. Its manifest MUST omit the Chrome native `sidePanel` permission.

#### Scenario: Inspect the production Chrome ZIP

- **WHEN** the production Chrome ZIP is prepared for store review
- **THEN** its manifest contains no `sidePanel` permission, and each remaining required or optional permission, host pattern, and content-script match has a documented purpose and the narrowest scope that supports it

#### Scenario: Exercise the package with the reduced permissions

- **WHEN** a user installs or updates to the packaged build and exercises sign-in, webpage saving, the in-page reading panel, and PDF saving
- **THEN** the in-page panel opens, sign-in and bookmark status work, and webpage, online PDF, and eligible local PDF saves complete through their existing entry points
