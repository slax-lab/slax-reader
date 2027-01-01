## ADDED Requirements

### Requirement: Topics come from recent publisher Collection articles

A topic build SHALL read only publicly readable members of publisher Collections published in the previous 72 hours. It MUST exclude future publication dates, placeholder titles, articles without readable text and duplicate URLs. Each topic SHALL hold 2 to 5 articles from at least 2 sources. Articles on a shared host SHALL be separated by byline, and those without a byline SHALL count as one source.

#### Scenario: One site covers a subject alone
- **WHEN** every article in a group comes from one source
- **THEN** the build produces no topic for that group

#### Scenario: Two accounts on a shared host
- **WHEN** two articles on `mp.weixin.qq.com` have different bylines
- **THEN** they count as two sources

### Requirement: Topic text is grounded in its articles

Each topic SHALL have a title, a summary and one description per article, in Chinese and English, written from the stored article text. The service SHALL add article URLs itself. It MUST reject text that names an unknown article or lacks a description, and one rejected topic MUST NOT stop the others.

#### Scenario: Unknown article in generated text
- **WHEN** generated text refers to an article that was not supplied
- **THEN** the topic is rejected and counted, and other topics are still returned

### Requirement: Matching uses the reader's own saves

Matching SHALL compare topics with the reader's saves from the previous 90 days, at most the newest 100, and SHALL use the stored average preference only when no such save is usable. It SHALL return at most one topic, and none when no topic reaches the minimum score. It MUST skip a topic when at least half of its articles were already delivered to or saved by the reader. It MUST NOT send reader data to a model. For a reader with an English interface, a topic SHALL have at least 2 English articles.

#### Scenario: Nothing fits
- **WHEN** every topic scores below the minimum
- **THEN** the result has no topic and the reason `no_match`

#### Scenario: Reader without saves
- **WHEN** a reader has no usable save or average preference
- **THEN** the strongest topic is returned with the reason `cold_start` and no related save

#### Scenario: Reader vectors cannot be read
- **WHEN** the vector read fails
- **THEN** the request fails and does not return a cold-start topic

### Requirement: Trial access is limited to operators and internal accounts

Trial requests SHALL require the operator secret, and matching SHALL accept only accounts on the internal email list. Trial requests MUST NOT write to a database, index or cache.

#### Scenario: Account outside the internal list
- **WHEN** an operator requests a match for another account
- **THEN** the request is rejected before any of that account's saves are read
