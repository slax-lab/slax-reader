## MODIFIED Requirements

### Requirement: Article feed requires a separately supplied public pool

Until an operator-supplied public article pool exists under a separately established contract, article recommendation SHALL return an empty list with reason `no_public_candidates`. It MUST NOT call article ANN, latest/popular candidate queries, candidate hydration or model inference. An ordinary save, starred or published/readable Collection membership, a shared bookmark row, foreign ownership or stale vector metadata MUST NOT supply or authorize that pool. The publisher-account Collections defined by `collection-discovery` are such a contract only for the Discover article stream and the topics defined by `morning-topic`; they do not supply `/v1/recommendations/articles`, which keeps returning `no_public_candidates`. No new pool endpoint, script, automatic admission rule or production cleanup is included in this correction. Article-marker write/filter requirements belong to `vector-v5-runtime`, not a second delta.

#### Scenario: Published Collection has relevant members
- **WHEN** an article-feed request arrives without a separately supplied public pool, even with a valid preference and public Collection members
- **THEN** the result is empty with `no_public_candidates`
- **AND** ANN, latest/popular queries, candidate hydration and model-call counts remain zero

#### Scenario: Old article marker remains in the index
- **WHEN** a stored article or chunk still has historical recommendable metadata
- **THEN** it does not admit a public article candidate or trigger cleanup as part of the request

#### Scenario: Publisher Collections exist
- **WHEN** publisher-account Collections have readable members and a reader requests `/v1/recommendations/articles`
- **THEN** the result is still empty with `no_public_candidates`, while the Discover article stream lists those members under `collection-discovery`
