# owned-bookmark-search-filtering Specification

## Purpose
Provide backward-compatible private bookmark retrieval in which fulltext and vector searches share the same current ownership and optional all-tags constraints, including successfully extracted PDF text.

## Requirements

### Requirement: Keyword search accepts optional stable tag filters

The bookmark search API SHALL accept a nonempty keyword and optional `tag_uuids` list. Omitted/empty tags SHALL preserve existing keyword-only behavior and response fields. Filters SHALL use distinct stable UUIDs, with a maximum of 20 tags and a keyword limit of 500 Unicode code points. Malformed input SHALL fail validation.

#### Scenario: An existing client submits only a keyword
- **WHEN** a client sends the existing keyword-only request
- **THEN** the API searches that user's saved titles and bodies and retains existing identifiers, ranking and highlight response fields

#### Scenario: Invalid request shape is submitted
- **WHEN** a request has a whitespace-only keyword, malformed tag UUIDs, too many tags or an oversized keyword
- **THEN** it fails validation without running unbounded search work

### Requirement: Both retrieval branches obey current all-tags ownership constraints

Fulltext and vector candidates SHALL belong to the authenticated user's current nondeleted saved bookmarks and carry every requested owned tag. Unknown/foreign tags SHALL yield no matches without ownership disclosure. Current constraints SHALL be checked before response publication, including when cached search associations are used.

#### Scenario: Two tags are selected
- **WHEN** one bookmark has both requested tags and another has only one
- **THEN** only the bookmark carrying both is eligible for either retrieval branch
- **AND** qualifying matches are not lost by filtering only an unrelated global vector top-K

#### Scenario: Ownership or tags change during retrieval
- **WHEN** a candidate is deleted or loses a requested tag before final response admission
- **THEN** that candidate is not returned using stale cached eligibility

#### Scenario: An unrelated account or source contains the term
- **WHEN** the term exists only in another user's article or an unsaved RSS/Collection body
- **THEN** cloud search does not return that content

### Requirement: Successfully extracted PDF text participates in both indexes

PDF text successfully extracted through URL capture or file upload SHALL enter the same fulltext and vector search paths as owned saved article text. Pending, empty or failed extraction MUST NOT be represented as completed body indexing. Index failure SHALL be diagnosable independently of successful file storage.

#### Scenario: A PDF body contains a unique term
- **WHEN** an owned PDF from either import path has completed extraction and indexing and its body contains a term absent from its title
- **THEN** the fulltext retrieval path can find that term
- **AND** the vector retrieval path receives and searches the extracted body representation
- **AND** optional tags and private ownership apply identically to ordinary articles

#### Scenario: A PDF has no usable text
- **WHEN** extraction is pending, empty or failed
- **THEN** the PDF can remain locally discoverable by metadata without claiming body-search coverage
- **AND** no OCR or successful indexing status is invented

#### Scenario: One index write fails
- **WHEN** extraction succeeds but a fulltext or vector write fails
- **THEN** the failure remains visible to the existing processing diagnostics and retry path
- **AND** successful byte storage alone does not establish complete search coverage

### Requirement: Admitted hits expose origin and user save time compatibly

The final current-ownership/tag admission SHALL project each returned bookmark's target URL and the active user's save timestamp. The API SHALL return additive `target_url` and ISO `created_at` fields without changing existing identifiers, ranking or highlights. Candidate enumeration before retrieval SHALL remain narrow; metadata MUST NOT be obtained from an unadmitted candidate or another user's save relation. Shared clients SHALL tolerate omission by older servers.

#### Scenario: Fulltext or vector retrieval finds a current owned bookmark
- **WHEN** either branch contributes a hit that passes final admission
- **THEN** its response includes the target URL and that user's saved-at timestamp
- **AND** a candidate whose ownership is revoked before admission contributes neither a hit nor metadata

### Requirement: The fulltext branch ranks all owned rows completely and highlights a bounded set

The bookmark search fulltext branch SHALL rank every candidate fulltext row of the user's eligible bookmarks that matches the normalized keyword expression, using one ranking query regardless of the number of candidate rows. It SHALL NOT drop matching rows because the candidate set is split into independently failing parts, because the database is overloaded, or because an excerpt cannot be produced. Highlight excerpts SHALL be produced only for a bounded number of the best-ranked rows; rows beyond the bound SHALL keep their rank and use the existing no-highlight excerpt. A failure of the ranking or highlight query SHALL fail the fulltext branch rather than return a partial fulltext result.

#### Scenario: A user with thousands of fulltext rows searches a common term
- **WHEN** an owned keyword matches rows across thousands of the user's fulltext shards
- **THEN** every matching eligible row is ranked by the same score as before
- **AND** the database work for ranking does not grow with one query per fixed-size group of candidates

#### Scenario: A multi-term keyword matches both title and content
- **WHEN** a keyword with two or more normalized terms matches rows by title proximity, content proximity, or both
- **THEN** those rows are returned with title and content highlights where the term occurs
- **AND** no matching row is omitted because excerpt generation fails

#### Scenario: More rows match than the highlight bound
- **WHEN** the number of matching rows exceeds the highlight bound
- **THEN** the best-ranked rows within the bound carry keyword-centred excerpts identical to the existing excerpt selection
- **AND** the remaining rows are still ranked and fused with vector results, using the existing no-highlight excerpt

#### Scenario: The fulltext database rejects the ranking query
- **WHEN** the ranking or highlight query fails
- **THEN** the fulltext branch reports a failure through the existing search error handling
- **AND** it does not present a subset of matching rows as the complete fulltext result

### Requirement: Every fulltext shard of an owned article is searchable

The fulltext branch SHALL rank every stored fulltext shard of each eligible bookmark, so a term that occurs only in a later shard of a long article can find it. Each bookmark SHALL be represented by its best-scoring shard.

#### Scenario: A term occurs only in the second shard of a long article
- **WHEN** an owned article is stored as several fulltext shards and the keyword occurs only in a later shard
- **THEN** the fulltext branch returns that article once, scored and highlighted from the matching shard

### Requirement: The fulltext relation mirror follows relation deletions

Deleting a user's bookmark relation in PostgreSQL through any deletion path, including the import-failure batch delete and account deletion, SHALL also delete the corresponding fulltext relation mirror row. Operators SHALL have a read-only way to list mirror rows whose PostgreSQL relation no longer exists, as DELETE statements they apply explicitly; trashed relations SHALL be kept.

#### Scenario: A user deletes failed import bookmarks
- **WHEN** the import-failure batch delete removes relations from PostgreSQL
- **THEN** the matching fulltext mirror rows are removed in the same operation

#### Scenario: A failed bookmark is covered by a new save
- **WHEN** saving a URL removes the user's relation to a failed or pending bookmark of the same URL
- **THEN** the matching fulltext mirror row is removed with it

#### Scenario: An operator prunes stale mirror rows
- **WHEN** the operator runs the pruning command against an exported mirror
- **THEN** it reads PostgreSQL in a read-only transaction and writes DELETE statements only for relations PostgreSQL no longer has, without applying them
