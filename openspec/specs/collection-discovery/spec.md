# collection-discovery Specification

## Purpose
A public, ranked Discover experience for browsing operator-published Collections and their newest articles, with subscribe actions and privacy-preserving personalization.

## Requirements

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

### Requirement: Publisher Collection pool

Discover SHALL list only open Collections with a public code whose non-deleted owner appears in the operator's publisher account list. A Collection SHALL be eligible only when its stored member count is at least 5 and its newest readable member was added within the last 90 days. Collections owned by ordinary readers SHALL NOT appear. Readable members SHALL satisfy the same visibility rules as Collection recommendation members.

#### Scenario: Ordinary reader's Collection

- **WHEN** an ordinary reader's open Collection has many readable members
- **THEN** it does not appear on Discover

#### Scenario: Thin or dormant publisher Collection

- **WHEN** a publisher Collection has 4 members, or its newest member was added 91 days ago
- **THEN** it does not appear on Discover

#### Scenario: Hidden member

- **WHEN** a publisher's newest member is moderated or no longer shared
- **THEN** it is not previewed or listed in the article stream, and the next readable member stands in for it

### Requirement: Ranking without personal data

For a visitor without a usable preference vector, Discover SHALL order Collections by a base score that combines the number of members added this week, the age of the newest publication among the newest members and the subscriber count, each on a bounded scale, and SHALL diversify that order using the Collections' mean-member vectors. A week SHALL start on Monday 00:00 in Asia/Shanghai. The member and weekly counts SHALL be maintained by database triggers when members are added, unstarred, deleted or moved, so that reading Discover never counts members. Fewer than 50 subscribers SHALL contribute only a proportionally small part of the score. The order SHALL NOT depend on preview articles. When Collection vectors cannot be read, the page SHALL still be served in base-score order.

#### Scenario: Weekly additions

- **WHEN** two Collections have equal subscriber counts and newest articles of the same age, and one added 20 articles this week while the other added 2
- **THEN** the Collection with more additions ranks above the other

#### Scenario: A new week

- **WHEN** a Collection's last addition was last week
- **THEN** Discover shows no additions for it this week, without any scheduled job resetting the count

#### Scenario: A handful of subscribers

- **WHEN** two otherwise equal Collections have 2 and 0 subscribers
- **THEN** their scores differ by less than 0.06 on the 0–1 scale

#### Scenario: Two near-duplicate Collections

- **WHEN** the two highest-scoring Collections have nearly identical mean-member vectors and a slightly lower Collection covers a different topic
- **THEN** the different topic is placed between them according to MMR with `λ = 0.7`

#### Scenario: Vector service unavailable

- **WHEN** the Collection vector read fails
- **THEN** Discover still returns every eligible Collection in base-score order and reports that the result is not personalized

### Requirement: Personalized ranking for signed-in readers

For a signed-in reader with an article preference vector, or failing that a Collection preference vector, Discover SHALL blend the reader's similarity to each Collection's mean-member vector with the base score, place the first four unsubscribed Collections first and mark them as recommended, and mark the reader's subscribed Collections as subscribed after all unsubscribed Collections. A signed-in reader without either preference SHALL receive the base order with subscription state and a cold-start indicator.

#### Scenario: Returning reader with saved articles

- **WHEN** a reader whose saved articles concern AI agents opens Discover
- **THEN** Collections whose members resemble those articles move ahead of their base-score position and the first four unsubscribed Collections are labelled as recommended

#### Scenario: Reader already subscribes to a Collection

- **WHEN** a signed-in reader subscribes to a Collection that would otherwise rank first
- **THEN** it appears after every unsubscribed Collection with a subscribed state and is not labelled as recommended

#### Scenario: New account

- **WHEN** a signed-in reader has neither preference vector
- **THEN** the order equals the anonymous order, subscribed Collections are still marked and moved last, and no Collection is labelled as recommended

### Requirement: Cross-Collection article stream

Discover SHALL show up to 24 articles, at most two from each eligible Collection, drawn from its 20 newest members among the readable ones added within the last 30 days and published within the last 180 days, preferring members with a cover and otherwise the newest, with no repeated article URL. Each article SHALL show its title, source, cover when one is available, and the Collection that contains it, and SHALL open its public article page. Anonymous and cold-start visitors SHALL see the articles by publication time. A personalized reader SHALL see articles ranked by similarity to their preference combined with recency and SHALL see matches labelled. A signed-in reader SHALL NOT see articles from Collections they subscribe to.

#### Scenario: Newest members without covers

- **WHEN** a Collection's two newest members have no cover and its third and fourth newest do
- **THEN** its stream articles are the third and fourth, while its cover card still shows the newest title

#### Scenario: High-volume Collection

- **WHEN** one Collection added 50 articles this week and others added a few each
- **THEN** that Collection contributes at most 2 of the listed articles

#### Scenario: Same article in two Collections

- **WHEN** two Collections contain the same URL, differing only by tracking parameters
- **THEN** the stream lists it once

#### Scenario: Subscribed Collection's articles

- **WHEN** a signed-in reader subscribes to a Collection
- **THEN** its articles leave their stream, while anonymous visitors still see them

### Requirement: Subscribe from a Collection or an article

Every Collection and every article on Discover SHALL offer the Collection's existing subscribe action, and all controls for the same Collection SHALL reflect one subscription state. A successful subscription on Discover SHALL keep the reader on Discover. An anonymous visitor who activates subscribe SHALL be offered the existing sign-in modal; after successful sign-in, the visitor SHALL return to `/discovery` and that Collection SHALL be subscribed once without another click. The subscribe click SHALL be recorded with `screen_name=discovery`, and the subscription SHALL record Discover as its referrer.

#### Scenario: Anonymous visitor subscribes from an article

- **WHEN** an anonymous visitor activates subscribe beside an article, signs in and is returned to Discover
- **THEN** the article's Collection is subscribed, every control for that Collection shows the subscribed state, and the visitor remains on Discover

#### Scenario: Signed-in reader subscribes twice in a row

- **WHEN** a signed-in reader subscribes to two Collections on Discover
- **THEN** both succeed without leaving the page

#### Scenario: Visitor dismisses the sign-in modal

- **WHEN** an anonymous visitor activates subscribe and closes the modal
- **THEN** nothing is subscribed and the page remains usable

### Requirement: Discover navigation

Reader Web SHALL show a Discover entry in the library sidebar for every signed-in reader without a Labs setting. The Discover page SHALL offer anonymous visitors a sign-in action and signed-in readers a link back to their library. Each Collection SHALL link to its public Collection page.

#### Scenario: Signed-in reader without Labs

- **WHEN** a signed-in reader who never enabled Labs opens the library
- **THEN** the sidebar contains Discover and selecting it opens `/discovery`

### Requirement: Front page and Collection wall

Discover SHALL open with a front page: a masthead with the date and the number of articles added this week, summed over the eligible Collections' weekly counts, a lead article with a cover, up to three further articles with covers from Collections other than the lead's, and the remaining stream articles. When a front-page cover turns out unusable in the browser, its slot SHALL pass to the next article with a cover. When no article has a usable cover, the lead SHALL be set without an image. A remaining article without a usable cover SHALL show its title in place of the image. Below it, Discover SHALL show every eligible Collection as a cover that displays an image from its newest covered article or its mark, its name, its newest article title, its article count, and a badge with the recommendation, the week's count or its last update. Each Collection SHALL keep one color from a fixed palette and SHALL show its avatar, the publisher account's picture as on the Collection page and in the Inbox, beside its name, in its panel and where an article has no usable cover; a Collection without a loadable avatar SHALL show its first character on its color instead.

Selecting a Collection's cover or chip SHALL open a dialog with its description, counts, subscribe action, up to six newest articles loaded from its public Collection page when the dialog opens, and a link to that page, without leaving Discover. Labels such as 今天更新 SHALL count calendar days in the reader's time zone and SHALL be rendered in the browser. Escape or the backdrop SHALL close the dialog and return focus to the control that opened it.

A visitor SHALL be able to filter the wall by text matched against Collection names, descriptions and preview titles without a network request. The page SHALL support light, dark and e-ink themes and remain usable without horizontal scrolling from 320px to desktop widths.

#### Scenario: Lead without a duplicated Collection

- **WHEN** the two newest articles with covers come from the same Collection
- **THEN** the first leads and the second moves to the strip of remaining articles, while the secondary slots take covered articles from other Collections

#### Scenario: Site icon as the newest cover

- **WHEN** the newest article's cover is a 64×64 site icon and the next article's cover is 1280×544
- **THEN** the icon is never shown enlarged, the next article leads, and the newest article appears in the strip with its title in place of the image

#### Scenario: Preview a Collection before subscribing

- **WHEN** a visitor selects a Collection cover
- **THEN** a dialog loads and lists that Collection's six newest articles with a subscribe action, and closing it returns focus to the cover

#### Scenario: Filter matches nothing

- **WHEN** a visitor types a term that matches no Collection
- **THEN** the wall shows a no-match message and clearing the term restores every Collection

#### Scenario: Narrow viewport

- **WHEN** Discover is opened at a 320px viewport in dark theme
- **THEN** stories stack in one column, the wall uses two columns, text and controls remain readable, and nothing overflows horizontally

### Requirement: Topic suggestions

Discover SHALL end with a section inviting visitors to suggest Collection topics. It SHALL offer an email link to the Slax Reader contact address and the existing feedback form. A signed-in visitor SHALL open the feedback form on the page; an anonymous visitor SHALL be asked to sign in first and returned to Discover.

#### Scenario: Signed-in reader suggests a topic

- **WHEN** a signed-in reader selects the feedback action in the suggestion section
- **THEN** the existing feedback form opens on Discover and a submitted suggestion is stored as general feedback

#### Scenario: Anonymous visitor suggests a topic

- **WHEN** an anonymous visitor selects the feedback action
- **THEN** the sign-in modal opens, while the email link remains available without signing in

### Requirement: Article display data

Discover SHALL decode HTML character references in stored titles and excerpts, including doubly encoded references. Covers SHALL be delivered through the signed image proxy; an article without an `http(s)` cover, or whose cover cannot be signed, SHALL be shown without an image. A cover SHALL be unusable when it fails to load, is narrower than 400 or shorter than 200 pixels, has a width more than three times its height or less than a third of it, or has a file name in its original address that names a favicon, logo, icon, badge or avatar or ends in `.svg` or `.ico`. An unusable cover SHALL NOT be shown; a Collection cover on the wall SHALL show the Collection's color and avatar or mark instead. A cover SHALL stay hidden until it has loaded and passed these checks. A WeChat description that contains only the original publication minute SHALL NOT be shown as an excerpt, and that minute SHALL be used as the article's publication time when it is earlier than the stored time.

#### Scenario: Encoded title

- **WHEN** a stored title reads `涉税争议的&quot;新赛道&quot;`
- **THEN** Discover shows `涉税争议的"新赛道"`

#### Scenario: Hotlink-protected cover

- **WHEN** an article's cover is hosted by WeChat
- **THEN** its cover URL points to the signed image proxy with the article URL as referer

#### Scenario: Banner-shaped cover

- **WHEN** an article's cover is a 1456×104 banner
- **THEN** the banner is not shown as a cropped strip, and the article is shown as an article without a cover

#### Scenario: Site logo as cover

- **WHEN** an article's cover is a 1024×1024 file named `app-logo.66344e903b.png`
- **THEN** the article is shown as an article without a cover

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
