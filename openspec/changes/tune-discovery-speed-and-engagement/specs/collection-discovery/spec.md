## MODIFIED Requirements

### Requirement: Public Discover page

Reader Web SHALL serve `/discovery` to anonymous and signed-in visitors without requiring sign-in. The page SHALL be rendered on the server with its Collections and articles, SHALL be indexable, and SHALL be listed in the sitemap. A missing, expired or rejected session token SHALL produce the anonymous page rather than an error or a sign-in redirect. Anonymous visitors SHALL share one copy of the page that is rebuilt at most about every 10 minutes, so a publisher addition may take that long to appear for them. Signed-in visitors SHALL get a page computed for their request over the same shared Collection pool, so publisher additions reach them with the same delay, while their subscription state and personal ranking SHALL reflect the time of the request. The shared copies SHALL be kept separately per environment. The HTML for a request without a session cookie or `Authorization` header SHALL be served from an edge copy at most 60 seconds old, kept per host and page language; a request with either SHALL never receive or populate that copy.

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

## ADDED Requirements

### Requirement: Discover engagement events

The Discover page SHALL record first-party events through the existing event system with `screen_name=discovery`, and analytics delivery SHALL never block or change the page. It SHALL record:

- one `screen_viewed` per page view with the sign-in and personalization state and, when present, the referrer's host and the `utm_source`, `utm_medium` and `utm_campaign` values, without full URLs;
- `discovery_section_viewed` once per section and page view when the lead story, the secondary stories, the article strip, the Collection wall or the topic-suggestion section first enters the viewport;
- `discovery_scroll_depth` once per page view for each of 25, 50, 75 and 100 percent of the page height reached;
- `discovery_strip_scrolled` after the reader scrolls the article strip and stops, when the furthest fully visible item is further than last reported, with that item's position and the item count;
- `element_clicked` for an article open (`discovery_article_open`, with the article, its Collection, its placement and position, and whether it was a match), a Collection panel open (`discovery_collection_open`, with its placement), the panel's link to the Collection page, the sign-in, My Inbox and topic-suggestion actions, and the existing subscribe click;
- `discovery_panel_closed` with the Collection and how long the panel was open;
- `discovery_filter_used` after the reader stops typing a changed, non-empty filter, with the query length and the number of matching Collections, without the query text.

Article links SHALL carry the existing entry hint so the article page's `bookmark_opened` reports `opened_from=discovery`, and the panel's link SHALL make the Collection page's `collection_opened` report `opened_from=discovery`.

#### Scenario: Reader scrolls to the wall

- **WHEN** a visitor opens Discover, scrolls through the article strip and down to the Collection wall
- **THEN** one `screen_viewed`, the section views up to the wall, the scroll depths reached and at least one `discovery_strip_scrolled` are recorded, each section and depth only once

#### Scenario: Reader opens an article from the strip

- **WHEN** a visitor opens the third strip article
- **THEN** `element_clicked` records `discovery_article_open` with `placement=strip` and `position=2`, and the article page records `bookmark_opened` with `opened_from=discovery`

#### Scenario: Analytics endpoint fails

- **WHEN** the event request fails
- **THEN** the page, its links, the panel and subscribing behave as without analytics

### Requirement: Discover sign-in attribution

A sign-in prompt opened on Discover SHALL carry an `auth_attribution` with `source_screen=discovery`, `presentation=modal`, the triggering element (`discovery_subscribe_button`, `discovery_sign_in_button` or `discovery_suggest_feedback`) and, for a subscription, the Collection code. The sign-in modal view and the Google button click SHALL carry it, the Google callback SHALL return it, and the API SHALL validate it at its boundary, drop unknown fields and attach a valid one to the existing `user_created` or `user_logged_in` fact, as for Collection-page attribution. It SHALL NOT establish identity, permissions or redirect authority, and invalid attribution SHALL NOT change the outcome of a valid sign-in. Apple sign-in SHALL keep accepting only its current attribution shapes.

#### Scenario: New account from a Discover subscription

- **WHEN** an anonymous visitor activates subscribe on a Discover article and creates an account with Google
- **THEN** the modal view, the Google click and the server `user_created` fact carry `source_screen=discovery`, `trigger_element_id=discovery_subscribe_button` and the Collection code

#### Scenario: Forged attribution

- **WHEN** a login request carries a Discover attribution with an unknown trigger or extra fields
- **THEN** the sign-in succeeds and the success fact omits the invalid attribution or its extra fields
