# Spec Delta

## MODIFIED Requirements

### Requirement: Per-branch protection contracts

Each long-lived branch SHALL have a protection contract — its state guarantee, allowed write paths, and entry conditions — and the branch rulesets SHALL enforce that contract. All three branches SHALL reject direct pushes, deletion, and non-fast-forward updates. The contracts differ because the branches gate different decisions:

- `dev` gates individual-change quality. Merging a pull request to `dev` SHALL require the `agent-config drift check`, `PR review gate` and `PR visual evidence` contexts, the per-suite application CI gate contexts, and one approving review including a code-owner review. Each application CI gate SHALL report exactly one status context with a stable, suite-unique name on every pull request; when a suite's scope is not selected by the pull request's diff, its gate SHALL report success (skipped scopes never block). All merge methods remain available on `dev`.
- `beta` gates batch release-readiness. Changes SHALL arrive only through pull requests whose head branch is `dev` or a `hotfix/*` branch. Merging SHALL require the `promotion integrity` context, the per-suite application CI gate contexts (so the assembled batch is validated as a whole at entry), and one approving review from a reviewer other than the pull request's author.
- `main` gates provenance. Changes SHALL arrive only through pull requests whose head branch is `beta` or a `hotfix/*` branch, and merging SHALL require the `promotion integrity` context carrying the stage evidence for that source and one approving review from a reviewer other than the pull request's author. The stage evidence: for a `beta` head, the head commit MUST have been deployed successfully to the beta environment by every deployment workflow the batch triggered (the deploy workflows are paths-filtered, so a batch that triggered none requires no deployment evidence); for a `hotfix/*` head, the head commit MUST have passed the application CI gates. Content validation is not repeated on `main`, so a tree arriving from `beta` is identical to the tree the `beta` stage validated. A `hotfix/*` head is the only sanctioned divergence from that identity — it carries content `beta` never validated — and the Hotfix flow requirement bounds the divergence by requiring propagation before any further promotion proceeds.

Only merge-commit merging SHALL be permitted on `beta` and `main`, enforced by the rulesets' allowed merge methods. Administrator bypass actors SHALL be configured in `pull_request` bypass mode on every long-lived branch ruleset, so an administrator can merge a pull request in exceptional cases but still cannot push directly. The human administrator merges promotion and hotfix pull requests once the required checks report success and the required approval is in place; agents never merge promotion, sync-back, or hotfix pull requests themselves.

#### Scenario: Direct push is rejected on every long-lived branch

- **WHEN** a contributor pushes a commit directly to `dev`, `beta`, or `main`
- **THEN** the push is rejected, and the change must go through a pull request instead

#### Scenario: A long-lived branch cannot be deleted or rewritten

- **WHEN** anyone attempts to delete or force-push `dev`, `beta`, or `main`
- **THEN** the operation is rejected by the ruleset

#### Scenario: Failing application CI blocks a dev pull request

- **WHEN** a pull request targeting `dev` has a failed application CI suite for a scope selected by its diff
- **THEN** that suite's gate context reports failure and the pull request cannot merge

#### Scenario: Unselected scopes never block a dev pull request

- **WHEN** a pull request targeting `dev` does not touch a suite's inputs, so that suite is skipped
- **THEN** that suite's gate context still reports success on the pull request and does not block merging

#### Scenario: A promotion from an unsanctioned source is rejected

- **WHEN** a pull request targeting `beta` or `main` has a head branch that is not the sanctioned upstream (`dev` for `beta`, `beta` for `main`) and not a `hotfix/*` branch
- **THEN** the `promotion integrity` check fails and the pull request cannot merge

#### Scenario: Merging into beta or main requires an approval

- **WHEN** a pull request targeting `beta` or `main` carries no approving review from a reviewer other than its author
- **THEN** the ruleset blocks the merge, whether the pull request is a promotion or a hotfix, and the approving review doubles as the explicit human release decision

#### Scenario: Squash and rebase merges are not offered on beta and main

- **WHEN** a pull request targeting `beta` or `main` is merged
- **THEN** only the merge-commit method is available, making the promotion and sync-back merge-commit discipline structural rather than documented

#### Scenario: An exceptional administrator merge stays pull-request-bound

- **WHEN** an administrator must merge a pull request that does not satisfy the requirements
- **THEN** the administrator bypass applies to the pull request merge only, and a direct push to the branch remains rejected

#### Scenario: Missing visual evidence blocks a dev pull request

- **WHEN** a pull request into `dev` changes a visible surface and its `PR visual evidence` result is failing
- **THEN** the pull request cannot merge until the media is delivered or a maintainer waives the missing groups

#### Scenario: Exempt and non-visual pull requests are not blocked

- **WHEN** a pull request into `dev` is a sync-back or has no visible surface
- **THEN** `PR visual evidence` reports success, so the required context never stays pending
