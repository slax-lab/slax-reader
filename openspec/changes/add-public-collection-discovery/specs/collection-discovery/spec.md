## ADDED Requirements

### Requirement: Public Discover page

Reader Web SHALL serve `/discovery` to anonymous and signed-in visitors without requiring sign-in. The page SHALL be rendered on the server with its Collections and articles, SHALL be indexable, and SHALL be listed in the sitemap. A missing, expired or rejected session token SHALL produce the anonymous page rather than an error or a sign-in redirect.

#### Scenario: Anonymous visitor opens Discover

- **WHEN** a visitor without a session requests `/discovery`
- **THEN** the server response contains eligible Collections and recent articles, and no sign-in page is shown

#### Scenario: Stale session cookie

- **WHEN** a visitor whose stored token has expired requests `/discovery`
- **THEN** the page renders the anonymous result

#### Scenario: Search engine discovery

- **WHEN** a crawler reads the sitemap
- **THEN** `/discovery` is listed and the page has a canonical URL, a title and a description

### Requirement: Publisher Collection pool

Discover SHALL list only open Collections with a public code whose non-deleted owner appears in the operator's publisher account list. A Collection SHALL be eligible only when it has at least 5 publicly readable members and its newest readable member was added within the last 90 days. Collections owned by ordinary readers SHALL NOT appear. Readable members SHALL satisfy the same visibility rules as Collection recommendation members.

#### Scenario: Ordinary reader's Collection

- **WHEN** an ordinary reader's open Collection has many readable members
- **THEN** it does not appear on Discover

#### Scenario: Thin or dormant publisher Collection

- **WHEN** a publisher Collection has 4 readable members, or its newest member was added 91 days ago
- **THEN** it does not appear on Discover

#### Scenario: Hidden member

- **WHEN** a publisher's member is moderated, unstarred, deleted or no longer shared
- **THEN** it is not counted, previewed or listed in the article stream

### Requirement: Ranking without personal data

For a visitor without a usable preference vector, Discover SHALL order Collections by a base score that combines the number of members published in the last 30 days, the age of the newest publication and the subscriber count, each on a bounded scale, and SHALL diversify that order using the Collections' mean-member vectors. Activity and freshness SHALL use the articles' publication time, not the time they were added. Fewer than 50 subscribers SHALL contribute only a proportionally small part of the score. The order SHALL NOT depend on preview articles. When Collection vectors cannot be read, the page SHALL still be served in base-score order.

#### Scenario: Backfill of old articles

- **WHEN** two Collections have equal subscriber counts and both added articles today, but one added 700 articles first published years ago and the other published 20 articles this week
- **THEN** the Collection with new publications ranks above the backfilled one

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

Discover SHALL show up to 24 readable articles added to eligible Collections within the last 30 days and published within the last 180 days, with at most 2 articles per Collection and no repeated article URL. Each article SHALL show its title, source, cover when one is available, and the Collection that contains it, and SHALL open its public article page. Anonymous and cold-start visitors SHALL see the articles by publication time. A personalized reader SHALL see articles ranked by similarity to their preference combined with recency, SHALL see matches labelled, and SHALL NOT see their own bookmarks, articles they already saved or articles from Collections they subscribe to.

#### Scenario: High-volume Collection

- **WHEN** one Collection added 50 articles this week and others added a few each
- **THEN** that Collection contributes at most 2 of the listed articles

#### Scenario: Same article in two Collections

- **WHEN** two Collections contain the same URL, differing only by tracking parameters
- **THEN** the stream lists it once

#### Scenario: Reader already saved an article

- **WHEN** a signed-in reader has saved a publisher article
- **THEN** that article does not appear in their stream, while anonymous visitors still see it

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

Discover SHALL open with a front page: a masthead with the date and the number of articles published in the last seven days, summed over the eligible Collections' week counts, a lead article with a cover, up to three further articles with covers from Collections other than the lead's, and the remaining stream articles. Below it, Discover SHALL show every eligible Collection as a cover that displays an image from its newest covered article or its mark, its name, its newest article title, its article count, and a badge with the recommendation, the week's count or its last update. Each Collection SHALL keep one color from a fixed palette.

Selecting a Collection's cover or chip SHALL open a dialog with its description, counts, subscribe action, up to six newest articles and a link to its public page, without leaving Discover. Escape or the backdrop SHALL close the dialog and return focus to the control that opened it.

A visitor SHALL be able to filter the wall by text matched against Collection names, descriptions and preview titles without a network request. The page SHALL support light, dark and e-ink themes and remain usable without horizontal scrolling from 320px to desktop widths.

#### Scenario: Lead without a duplicated Collection

- **WHEN** the two newest articles with covers come from the same Collection
- **THEN** the first leads and the second moves to the strip of remaining articles, while the secondary slots take covered articles from other Collections

#### Scenario: Preview a Collection before subscribing

- **WHEN** a visitor selects a Collection cover
- **THEN** a dialog lists that Collection's six newest articles with a subscribe action, and closing it returns focus to the cover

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

Discover SHALL decode HTML character references in stored titles and excerpts, including doubly encoded references. Covers SHALL be delivered through the signed image proxy; an article without an `http(s)` cover, or whose cover cannot be signed, SHALL be shown without an image. A cover that fails to load, or whose width is more than three times its height or less than a third of it, SHALL be replaced by the Collection's color and mark. A WeChat description that contains only the original publication minute SHALL NOT be shown as an excerpt, and that minute SHALL be used as the article's publication time when it is earlier than the stored time.

#### Scenario: Encoded title

- **WHEN** a stored title reads `涉税争议的&quot;新赛道&quot;`
- **THEN** Discover shows `涉税争议的"新赛道"`

#### Scenario: Hotlink-protected cover

- **WHEN** an article's cover is hosted by WeChat
- **THEN** its cover URL points to the signed image proxy with the article URL as referer

#### Scenario: Banner-shaped cover

- **WHEN** an article's cover is a 1456×104 banner
- **THEN** the article shows its Collection's color and mark instead of a cropped strip of the banner
