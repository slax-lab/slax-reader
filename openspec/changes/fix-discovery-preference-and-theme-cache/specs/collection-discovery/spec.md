# collection-discovery

## MODIFIED Requirements

### Requirement: Public Discover page

Reader Web SHALL serve `/discovery` to anonymous and signed-in visitors without requiring sign-in. The page SHALL be rendered on the server with its Collections and articles, SHALL be indexable, and SHALL be listed in the sitemap. A missing, expired or rejected session token SHALL produce the anonymous page rather than an error or a sign-in redirect. Anonymous visitors SHALL share one copy of the page that is rebuilt at most about every 10 minutes, so a publisher addition may take that long to appear for them. Signed-in visitors SHALL get a page computed for their request over the same shared Collection pool, so publisher additions reach them with the same delay, while their subscription state and personal ranking SHALL reflect the time of the request. The shared copies SHALL be kept separately per environment. The HTML for a request without a session cookie or `Authorization` header SHALL be served from an edge copy at most 60 seconds old, kept per host, page language and theme preference; a request with either SHALL never receive or populate that copy, and a request whose theme cookie holds a value that is not a theme SHALL neither receive nor populate it.

#### Scenario: Anonymous visitor opens Discover

- **WHEN** a visitor without a session requests `/discovery`
- **THEN** the server response contains eligible Collections and recent articles, and no sign-in page is shown

#### Scenario: Shared anonymous page

- **WHEN** several anonymous visitors open Discover within 10 minutes of the page being built
- **THEN** they receive the same copy without a database read, and the first visit after that window still receives it while one rebuild runs in the background

#### Scenario: Signed-in visitor after subscribing

- **WHEN** a signed-in reader subscribes to a Collection and reloads Discover
- **THEN** the page is computed for that request and shows the Collection as subscribed, last on the wall, without reading the Collections' members from the database

#### Scenario: Edge copy of the anonymous HTML

- **WHEN** two visitors without a session request `/discovery` in Chinese within 60 seconds, and then a visitor requests it in English
- **THEN** the second Chinese visitor receives the first one's HTML from the edge, and the English visitor receives English HTML

#### Scenario: Theme preference keeps its own edge copy

- **WHEN** a visitor without a session whose theme preference is dark requests `/discovery` in Chinese within 60 seconds of a light-theme visitor
- **THEN** the dark visitor does not receive the light visitor's HTML, and a later dark visitor receives the dark one

#### Scenario: Session cookie bypasses the edge copy

- **WHEN** a visitor whose browser holds a session cookie requests `/discovery`
- **THEN** the HTML is rendered for that request and is not stored at the edge, even when the token turns out to be expired

#### Scenario: Environments share a Redis database

- **WHEN** the beta and production Workers use the same Redis database
- **THEN** each reads and writes only its own Discover copies

#### Scenario: Stale session cookie

- **WHEN** a visitor whose stored token has expired requests `/discovery`
- **THEN** the page renders the anonymous result

#### Scenario: Search engine discovery

- **WHEN** a crawler reads the sitemap
- **THEN** `/discovery` is listed and the page has a canonical URL, a title and a description

### Requirement: Personalized ranking for signed-in readers

For a signed-in reader with an article preference vector, or failing that a Collection preference vector, Discover SHALL blend the reader's similarity to each Collection's mean-member vector with the base score, place the first four unsubscribed Collections first and mark them as recommended, and mark the reader's subscribed Collections as subscribed after all unsubscribed Collections. The two preference vectors SHALL be read independently, so a failure to read one SHALL NOT discard the other. A signed-in reader without either preference SHALL receive the base order with subscription state and a cold-start indicator; when a read failed and no usable preference remains, the page SHALL receive the base order with subscription state and without the cold-start indicator.

#### Scenario: Returning reader with saved articles

- **WHEN** a reader whose saved articles concern AI agents opens Discover
- **THEN** Collections whose members resemble those articles move ahead of their base-score position and the first four unsubscribed Collections are labelled as recommended

#### Scenario: Reader already subscribes to a Collection

- **WHEN** a signed-in reader subscribes to a Collection that would otherwise rank first
- **THEN** it appears after every unsubscribed Collection with a subscribed state and is not labelled as recommended

#### Scenario: New account

- **WHEN** a signed-in reader has neither preference vector
- **THEN** the order equals the anonymous order, subscribed Collections are still marked and moved last, and no Collection is labelled as recommended

#### Scenario: Collection preference cannot be read

- **WHEN** a signed-in reader with a saved-article preference opens Discover while their Collection preference cannot be read
- **THEN** the page is personalized by the saved-article preference
