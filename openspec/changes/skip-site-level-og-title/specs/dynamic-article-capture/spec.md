## ADDED Requirements

### Requirement: Ignore a site-level og:title for a more specific page title

For regular pages, the API SHALL NOT use `og:title` as the bookmark title when `og:site_name` is present and `og:title` equals the site name or starts with the site name followed by a title separator. In that case it SHALL use the existing fallback title order and remove a trailing separator and site name from the result. It SHALL keep `og:title` when no fallback title remains. It SHALL keep the current title selection for all other pages.

#### Scenario: Single-page app keeps a site slogan in og:title

- **WHEN** the client captures a page whose `og:site_name` is `ReadFriends`, whose `og:title` is `ReadFriends — 值得长期跟踪的英文专栏`, and whose `<title>` is `Who Killed the AI Trade? · ReadFriends`
- **THEN** the parsed title is `Who Killed the AI Trade?`

#### Scenario: Ordinary og:title with a site suffix

- **WHEN** a page has `og:site_name` `TechCrunch` and an `og:title` that ends with `| TechCrunch`
- **THEN** the parsed title is that `og:title` without change

#### Scenario: Article og:title that starts with the site name

- **WHEN** a page has `og:site_name` `GitHub`, `og:title` `GitHub - microsoft/vscode: Visual Studio Code`, and `<title>` `GitHub - microsoft/vscode: Visual Studio Code · GitHub`
- **THEN** the parsed title is `GitHub - microsoft/vscode: Visual Studio Code`

#### Scenario: Page without og:site_name

- **WHEN** a page has an `og:title` and no `og:site_name`
- **THEN** the parsed title is that `og:title`
