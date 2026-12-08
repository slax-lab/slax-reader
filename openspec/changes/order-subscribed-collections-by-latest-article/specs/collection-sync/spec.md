## ADDED Requirements

### Requirement: Collection order by original publication time

Collection articles SHALL be ordered by their original publication time (`published_at`), newest first, on the public collection page and in the Inbox collection feed, and the collection page SHALL group and date articles by the same time. The Inbox feed switcher SHALL list subscribed collections by the newest `published_at` among each collection's starred articles, newest first; collections without articles SHALL follow, ordered by subscription time, newest first, with the collection id breaking ties. The local-first and REST loading paths SHALL apply the same order, and paginated REST results SHALL be ordered before the page is taken. Unread state SHALL keep using the time an article was starred into the collection.

#### Scenario: A publisher back-fills an older article
- **WHEN** a collection publisher stars an article whose original publication time is earlier than the collection's newest article
- **THEN** the article appears under its own publication month, below newer articles, and the collection still shows as having something new

#### Scenario: A collection publishes the newest article
- **WHEN** a subscribed collection receives an article whose publication time is later than every other subscribed collection's latest article
- **THEN** that collection appears first in the feed switcher, whether or not the reader has opened it

#### Scenario: Opening a collection
- **WHEN** the reader opens a subscribed collection and its read state changes
- **THEN** the feed switcher order does not change

#### Scenario: Collection without articles
- **WHEN** a subscribed collection has no starred article
- **THEN** it appears after every collection that has one
