## MODIFIED Requirements

### Requirement: Committed mutation paths request maintenance

Content capture and repair SHALL enter the existing maintenance Workflow after content commit or native acceptance, preserving current eligibility and owner identity. Star/unstar, individual share changes and deletion SHALL dispatch relation-only events after business commit, without requiring source readiness or embedding. Restore and new content continue through content processing. Collection status/default-share events SHALL publish existing group sums without rereading member bodies, member vectors, full-member timestamp SQL or recomputing owner interests. Archive alone remains neutral. After an article write that submitted an index mutation, an article event SHALL wait 10 minutes before publishing owner state, so the article result has normally been applied by the index. A write that submitted no mutation, such as a relation-only event on an existing article or a reused unchanged vector, SHALL publish without waiting. Accepted article results SHALL then be verified visible before owner state is applied, within the same retryable step that applies it; that step SHALL retry without applying owner state while the article result is not visible. An article event SHALL therefore take three steps: article write, the wait, and owner publication. A failed owner publication SHALL be rewritten in its own retry step. The article event SHALL NOT verify that its published owner projections are visible, because no later step reads them. Collection and user targets keep one write step and one visibility step. No owner update SHALL enumerate subscribers or materialize their preferences. Account deletion SHALL prevent old jobs from recreating profiles.

#### Scenario: Collection content changes
- **WHEN** an article contribution changes
- **THEN** available owner aggregates update without subscriber enumeration or full-history rebuild

#### Scenario: A Collection has many subscribers
- **WHEN** the same owner event runs with different subscriber counts
- **THEN** the number of owner operations does not grow with subscriber count

#### Scenario: An article event updates its owner
- **WHEN** an article event publishes the owner's article preference and one owned Collection
- **THEN** the Workflow runs exactly three steps: article write, a 10-minute wait, and owner publication, and it does not check the published projections afterwards

#### Scenario: The article write changed nothing
- **WHEN** an article event's write submits no index mutation, as for a star change on an existing article
- **THEN** the Workflow publishes owner state right after the write, without the wait

#### Scenario: The article result is still not visible after the wait
- **WHEN** owner publication starts after the wait while the accepted article result is still not visible
- **THEN** that step fails without applying owner state and its retry applies the owner state once after the result becomes visible

#### Scenario: A publication fails
- **WHEN** owner publication reports one projection as failed
- **THEN** only that projection is rewritten in its own retry step and the owner contribution is not applied again

#### Scenario: New bookmark relation precedes content capture
- **WHEN** a pending relation is created
- **THEN** content maintenance waits for committed content, while explicit later relation cleanup is not blocked by source status

#### Scenario: Old indexing fails during post-processing
- **WHEN** legacy search indexing fails after source commit
- **THEN** existing new-vector admission stays independent without origin refetch

#### Scenario: Subscription-only change
- **WHEN** a user subscribes, cancels or expires
- **THEN** request-time reads reflect current eligibility without dispatching vector maintenance

#### Scenario: Account deletion races with an old request
- **WHEN** an old publication is retried for a deleted account
- **THEN** current account state removes obsolete projections and clears owner state rather than recreating it
