# Spec Delta

## ADDED Requirements

### Requirement: Account-scoped page data persists across same-account generations

Page data that was loaded for the current account SHALL remain displayed when the account context generation advances without a change of local account key, such as a token rotation for the same account or a failed server identity check for an unchanged token. Such an advance SHALL NOT blank the page, discard the displayed data, remount account-scoped panels, or refetch that data. A change of local account key, including login, logout and account switch, SHALL keep clearing prior account-scoped data immediately and reloading it for the new context.

#### Scenario: Daily token rotation on an open reader page
- **WHEN** the owner has a server-rendered bookmark reader page open
- **AND** the daily token refresh replaces the session token with a new token for the same account
- **THEN** the article, its highlights and the open side panel stay displayed throughout
- **AND** the rotation does not cause the page to request the bookmark content or its marks again

#### Scenario: Identity check fails for the current token
- **WHEN** a `/v1/user/me` check fails while a bookmark reader page is open and the session token is unchanged
- **THEN** the displayed article and highlights stay in place without being fetched again

#### Scenario: Another account becomes active on an open reader page
- **WHEN** the user logs out or another account becomes active while a bookmark reader page is open
- **THEN** detail loaded for the previous account is removed immediately
- **AND** the page loads the detail again for the new context, and responses started for the previous account cannot populate it

#### Scenario: Hydrating detail rendered for another account
- **WHEN** the browser's current account differs from the account the server rendered the reader page for
- **THEN** the server-rendered detail is not displayed and the page loads the detail for the current account
