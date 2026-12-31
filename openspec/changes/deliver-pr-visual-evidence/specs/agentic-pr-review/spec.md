# Spec Delta

## MODIFIED Requirements

### Requirement: Reviews are skipped for fork pull requests

The system MUST NOT execute the review agent automatically for pull requests whose head branch lives in a fork, and MUST NOT require repository secrets for those automatic runs. Fork contributions spend inference budget only when a maintainer asks: an accepted `/review` request from an actor with write access MUST run one review of the current head. That request MUST NOT authorize later pushes; each later head again needs its own request. For a skipped review the merge gate MUST still report a non-pending, passing result, so an un-reviewed fork pull request is never blocked by a permanently missing check.

#### Scenario: Fork pull request is skipped cleanly

- **WHEN** a pull request is opened from a fork of this repository
- **THEN** no agent execution occurs, no repository secret is used, and the gate reports a passing result for that commit

#### Scenario: Maintainer requests a review of a fork pull request

- **WHEN** an actor with write access comments `/review` on an open fork pull request
- **THEN** one review of the current head runs, and the gate reports its verdict for that head

#### Scenario: A later push needs a new request

- **WHEN** the fork author pushes after a maintainer-requested review
- **THEN** no review starts automatically; the earlier request does not cover the new head

#### Scenario: The workflow-approval button is not a review request

- **WHEN** a maintainer clicks **Approve workflows to run** for a first-time contributor
- **THEN** CI workflows start, but no AI review runs and no review budget is spent


### Requirement: The merge gate declares readiness for human review

The system SHALL maintain the label `review-ready` on a pull request as the explicit state "a human review can start now", consumed by notification tooling. It replaces the earlier `ready-for-human-review` label: once the rollout switch selects the new rule, the system MUST stop writing `ready-for-human-review`, and MUST NOT delete that label definition, because deleting a label removes it from closed pull requests. While the notification bridge migrates, both labels MAY be read by it; only `review-ready` is written. After the bridge stops reading the old label, the old label MUST be marked deprecated: its description says it is no longer used and names `review-ready`, its color is gray, and it is renamed to `deprecated-ready-for-human-review`. The label MUST be added only when all of these hold for the pull request's **current head and body**: the pull request is open and not a draft; the `PR review gate` result for that head is passing; and the `PR visual evidence` result is passing (verified, not applicable, or validly waived) for that head and body. For a pull request whose head branch lives in a fork, the gate result is the existing passing skip, so readiness rests on the visual evidence result and the open, non-draft state. The label MUST be removed when any of those conditions stops holding, including a failing or missing visual evidence result. Only trusted workflows running default-branch code with write tokens MUST add or remove the label; fork-supplied code MUST NOT be able to change it. A label set for a fork pull request MUST record in its announcement facts that no AI review ran. The label describes a pull request that can enter human review now, so a passing skip about a pull request that cannot enter human review MUST NOT add it. A result about a commit that is no longer the pull request's head MUST NOT change the label: only a status for the current head may update what the open pull request says about itself. When the gate reports no status for a run it MUST NOT change the label.

The label MUST NOT change merge requirements: the required status check remains the only automated gate, and the label neither blocks nor authorises a merge. Adding an already-present label MUST be idempotent and MUST NOT be treated as an error. Removing a label that is not present MUST NOT be treated as an error.

Exactly one workflow MUST write the label. It MUST evaluate again on a new commit on the head branch, a reopen, a draft conversion, a ready-for-review transition (which starts a new review), a close, and whenever the gate, the visual evidence check or its watchdog reports a result; those reporters MUST NOT write the label themselves and instead request an evaluation. Evaluations for one pull request MUST run one at a time, each deciding from the live state it reads, so the last evaluation reflects every earlier change. The workflow MUST run with a token that can write labels on fork pull requests. Its failures MUST NOT fail the pull request's checks, and the next evaluation MUST correct a stale label it finds.

#### Scenario: A passing gate adds the label

- **WHEN** the gate reports a passing status for the pull request's current head
- **THEN** the pull request carries `review-ready`

#### Scenario: A draft is never labelled
- **WHEN** the review run is declined because the pull request is a draft (a passing skip), or the gate reports any result for a draft pull request
- **THEN** the pull request does not carry `review-ready`

#### Scenario: A closed or forked head is never labelled
- **WHEN** a passing verdict arrives for a pull request that is closed, or for a fork pull request whose visual evidence result is not passing
- **THEN** the pull request does not carry `review-ready`, and an existing label is removed. The scenario name is kept as a historical label: a fork pull request whose visual evidence passes is labelled, per the scenario below

#### Scenario: A failing gate removes the label

- **WHEN** the gate reports a failing status for the pull request's current head
- **THEN** the pull request does not carry `review-ready`

#### Scenario: A superseded result does not touch the label

- **WHEN** the gate reports a result for a commit that is no longer the pull request's head
- **THEN** that result does not change the label

#### Scenario: A new head drops the label

- **WHEN** a commit is pushed to the head branch, or the pull request is reopened, converted to draft, marked ready for review, or closed
- **THEN** the readiness workflow evaluates again and removes the label unless the new state is ready, and a missing label is not an error

#### Scenario: The label does not affect mergeability

- **WHEN** a pull request carries or lacks the label
- **THEN** the ruleset's required checks and review requirements alone decide whether it can merge

#### Scenario: An unconfirmed on-demand run does not change the label

- **WHEN** an on-demand run is created by a trigger the gate does not confirm as an accepted `/review` request
- **THEN** the gate reports no status for it and the pull request's `review-ready` label is unchanged

#### Scenario: Missing visuals hold back readiness

- **WHEN** the review gate passes but the visual evidence check reports missing required media for the current head
- **THEN** the pull request does not carry `review-ready`, so no review announcement is triggered

#### Scenario: A fork with complete visuals becomes ready

- **WHEN** a non-draft fork pull request passes the visual evidence check and the gate reports its passing skip
- **THEN** the pull request carries `review-ready`, and the readiness facts say no AI review ran

#### Scenario: A first-time fork awaiting workflow approval becomes ready

- **WHEN** a non-draft fork pull request passes the visual evidence check while its review workflow waits for a maintainer to approve workflow runs, so the gate has reported nothing for the head
- **THEN** the missing gate result counts as the fork's passing skip and the pull request carries `review-ready`; a failing or pending gate status still blocks it

#### Scenario: A reopen does not clear a gate failure

- **WHEN** a pull request whose gate failed on the current head is closed and reopened, or converted to draft and marked ready
- **THEN** the failure still blocks the label; only a passing result, or for a fork a passing skip, counts after the transition

#### Scenario: Concurrent results converge

- **WHEN** the gate and the visual evidence check report for the same head at about the same time
- **THEN** each requests an evaluation, the evaluations run one after another, and the label matches both results after the last one

#### Scenario: A fork without required visuals stays unlabelled

- **WHEN** a non-draft fork pull request fails the visual evidence check
- **THEN** the pull request does not carry the label

#### Scenario: A body edit removes visuals after readiness

- **WHEN** the pull request carries the label and an edit removes a required image
- **THEN** the label is removed on the same evaluation that reports the visual failure

#### Scenario: Fork code cannot set its own readiness

- **WHEN** a fork pull request changes the readiness tooling or workflows in its diff
- **THEN** label decisions still come from the default-branch code, and the diff cannot add or keep the label
#### Scenario: The old label is no longer written

- **WHEN** a pull request becomes ready for human review after this change
- **THEN** it carries `review-ready`, does not gain `ready-for-human-review`, and the old label definition still exists in the repository

#### Scenario: The old label is deprecated after migration

- **WHEN** the notification bridge no longer reads `ready-for-human-review`
- **THEN** the label is renamed to `deprecated-ready-for-human-review`, is gray, and its description says not to use it and names `review-ready`; closed pull requests that carried it still carry the renamed label
