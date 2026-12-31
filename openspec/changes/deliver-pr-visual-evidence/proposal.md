# Proposal

## Why

[PR #939](https://github.com/slax-lab/slax-reader/pull/939) described two comparisons but showed neither: the author could push to the fork, not upload through the upstream PR command. [Same-repository changes](https://github.com/slax-lab/slax-reader/pull/937) also reached review without media, so fixing upload permissions alone will not give reviewers a reliable first look.

Reviewers also learn about work through the `ready-for-human-review` label, which the notification bridge turns into the Feishu review announcement. Today the label ignores visual evidence, and fork pull requests can never carry it, so a fork contribution either reaches review without visuals or never reaches the announcement at all.

## What Changes

- First prove that an authorized contributor can publish two matched image pairs and a short recording from an existing public fork with Issues disabled, without upstream write access. Stop for a decision if that trial fails.
- Provide a project-owned publishing command for agent-captured media. Prefer native upstream attachments when permitted; otherwise use the existing writable public fork. Verify the rendered PR and public media before requesting review.
- **BREAKING** for author agents: an upload explanation is not a delivery waiver. Keep incomplete work out of formal review unless a separate authorized maintainer explicitly grants a scoped, traceable exception. Preserve pre-PR hands-on acceptance.
- Report a `PR visual evidence` check on every task pull request, including forks. Missing, stale or broken required visuals report **failure** with a summary that says the pull request is not ready for review and names the missing groups. The check becomes a required `dev` merge context once a replay of the 20 most recent pull requests shows no false failures; a maintainer waiver covers individual false positives after that.
- **BREAKING** for the review readiness label: a new label `review-ready` replaces `ready-for-human-review`. It requires the visual evidence check to pass for the current head and body, and it is maintained for fork pull requests too. For forks the AI review is skipped by the existing policy, so readiness means "not a draft and visual evidence passed", and the readiness announcement states that no AI review ran. Label writes come only from trusted default-branch workflows. The old label stops being written. After migration it is renamed to `deprecated-ready-for-human-review`, turned gray, and its description says not to use it; it is not deleted, so closed pull requests keep it. A new name is used because the meaning changes from "automated checks passed" to "a human review can start now", and a fork label must not read as "AI reviewed".
- Clarify the existing fork review policy: forks are never reviewed automatically, but a maintainer may request one AI review with `/review`. This matches the [original intent](../archive/2026-09-24-review-on-push/proposal.md): external pushes must not spend inference budget without a maintainer's say.

## Capabilities

### New Capabilities

None. Visual presentation and evidence delivery belong to the existing verification contract.

### Modified Capabilities

- `change-verification`: separate reviewer-visible results from upload transport; define publication, independent read-back, escalation, waiver and check behavior.
- `release-branching`: add `PR visual evidence` to the contexts required to merge into `dev`.
- `agentic-pr-review`: make readiness depend on visual evidence; extend the readiness label to fork pull requests; state that the fork skip covers automatic runs and that `/review` from an authorized maintainer runs one review.

## Non-goals

No contributor-owned setup beyond an existing authorized fork and CLI, manual uploads, new hosting service, Git media, product UI changes, generic screenshot farm, automated aesthetic judgments, or automatic AI review of forks. The GitHub **Approve workflows to run** button keeps its meaning (it starts CI for first-time contributors) and does not start an AI review. This change does not modify `beta` or `main` protection.

Feishu routing lives in `slax-notify-bridge` and is a separate change, `notify-fork-pull-requests`, in that repository: a first "external contribution" announcement on fork creation, and accepting fork authors for the readiness announcement. This repository only changes when the label is set.

## Impact

Repository tooling, tests, PR template, verification and review guidance, agent rule sources, a new trusted `pull_request_target` workflow for the visual check, and the readiness logic in `tooling/pr-readiness.mjs`, run only by the new `pr-readiness.yml` (replacing `pr-review-readiness-reset.yml`). The fork route depends on an undocumented GitHub interface, not a guaranteed public API. Only synthetic or explicitly cleared public media may be published. Live trials and the live ruleset update require separate authorization; applying ruleset mutations stays a human-invoked local operation.

The label is a cross-repository contract with `slax-notify-bridge`. Deploy order: (1) the bridge reads both `ready-for-human-review` and `review-ready` and accepts fork authors; (2) this repository switches to writing `review-ready` and turns on the visual-evidence condition; (3) the bridge stops reading the old label; (4) the old label is deprecated. Reversing step 1 and 2 leaves ready pull requests unannounced. Deprecating before step 3 makes the bridge miss the renamed label.
