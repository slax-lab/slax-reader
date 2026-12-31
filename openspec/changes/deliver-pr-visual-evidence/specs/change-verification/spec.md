# Spec Delta

## MODIFIED Requirements

### Requirement: Behavior changes are exercised in a running environment before review

A change that alters observable behavior SHALL NOT be presented for review (pull request opened or marked ready) until the changed behavior has been exercised in a running environment. The scenarios to exercise SHALL be derived from the change's own delta-spec WHEN/THEN scenarios and proposal intent — they are the acceptance criteria — and from the affected app's documented smoke flows, which guard against regression. The exercise is driven by an agent wherever an agent can operate the environment (browser-use, computer-use, API calls); human verification is reserved for what an agent cannot judge, such as whether behavior matches design intent. For UI-visible changes this human judgment is a hard precondition for opening the pull request: the human exercises the change hands-on in the agent-prepared running environment, and the adjustment loop closes before the pull request opens — unlike agent-executable verification, this acceptance step has no declared-gap path. Automated checks (typecheck, lint, unit and integration tests) MUST also run, but MUST NOT substitute for exercising the behavior. A verification gap MAY be declared only for a blocking obstacle as defined in "Verification gaps are limited to blocking obstacles"; presenting the change with no account of verification, or with a gap for verification the author could perform, is not acceptable. A change that touches code without altering observable behavior (a refactor) SHALL record smoke-level verification derived from its diff's touched surface, any related living specs, and the affected app's documented smoke flows. Documentation-, comment-, and typo-scale changes are exempt when the change states the exemption.

#### Scenario: Behavior change is verified before its pull request

- **WHEN** an agent completes a behavior-changing implementation and prepares its pull request
- **THEN** the pull request is not opened until the changed behavior has been exercised in a running environment, except for parts blocked by a declared blocking obstacle

#### Scenario: Verification scenarios come from the change's spec

- **WHEN** a behavior change carries an OpenSpec change with delta-spec scenarios
- **THEN** the exercised scenarios cover those WHEN/THEN scenarios and the proposal's intent before the pull request opens

#### Scenario: Non-behavioral code change is smoke-tested from its diff

- **WHEN** a change touches code without altering observable behavior (a refactor) and has no OpenSpec proposal
- **THEN** the pull request records smoke-level verification of the diff's touched surface, any related living specs, and the affected app's documented smoke flows

#### Scenario: Documentation-only change is exempt

- **WHEN** a change touches only documentation, comments, or typos
- **THEN** it may be presented for review without running-environment verification, stating the exemption in its Test plan

#### Scenario: UI-visible change carries the design verification matrix

- **WHEN** a behavior change alters UI presentation
- **THEN** the evidence includes screens across the themes, responsive widths, and recorded states that `DESIGN.md` requires, attached as pull request media before formal review except for the exact delivery scope of a valid visual waiver; a waiver never changes the verification matrix or hands-on acceptance

#### Scenario: UI-visible change is accepted hands-on before its pull request

- **WHEN** a behavior change alters UI presentation or user-facing interaction and its implementation and agent-driven verification are complete
- **THEN** the agent hands the human a running environment and the acceptance checklist, the human exercises the change hands-on and confirms it matches intent — any requested adjustments implemented and re-verified first — and only then is the pull request opened

#### Scenario: Mobile behavior change requires native acceptance

- **WHEN** a behavior change affects the mobile app
- **THEN** acceptance is exercised on real Android/iOS targets, and unit, host, or browser checks alone do not establish it

### Requirement: Media evidence stays out of git history

Verification media MUST NOT enter git history. Except for the exact scope of a valid visual delivery waiver, screenshots and recordings SHALL be delivered as GitHub attachments rendered in the pull request body before formal review. The upload repository MAY differ from the pull request repository. Only synthetic or otherwise cleared public content SHALL be published to public repositories. The text record (`validation.md` and the Test plan) MUST stand alone: it stays complete and reviewable without the media, because the automated review evaluates text only and the record outlives the attachment links.

#### Scenario: UI verification attaches media without committing it

- **WHEN** a change includes UI verification with unwaived screenshots or recordings
- **THEN** the media appears as GitHub attachment links in the pull request body and no media files appear in the diff

#### Scenario: Text record survives dead links

- **WHEN** an attachment link in an old pull request becomes unavailable
- **THEN** `validation.md` and the Test plan still describe what was verified and what the result was

#### Scenario: Publication is unsafe

- **WHEN** a proposed public capture contains uncleared personal content
- **THEN** the agent withholds the file and recaptures safe data or reports a blocker before any upload

## ADDED Requirements

### Requirement: Reviewers can inspect the current visual change inline

A user-visible task PR SHALL present one to three captioned groups under Key visuals near its summary, except for explicitly waived groups. Additional independent surfaces MAY have more groups with a stated reason. Captions SHALL identify the surface, state, theme, width and visible change. These highlights MUST NOT replace full verification evidence or prior hands-on acceptance. Any change to a user-facing application SHALL be treated as possibly visible: it needs key visuals unless Key visuals declares that visuals do not apply, with a specific reason. Only files that never ship to a user (tests, fixtures, stories, developer documents and tool configuration) are outside that scope. The check SHALL question a declaration when the change touches user interface files. A visible change that a still cannot usefully show either uses a recording or needs a maintainer waiver. A technical failure is not non-applicability.

#### Scenario: Existing surface changes

- **WHEN** a shipped surface changes
- **THEN** the reviewer sees distinct before and after images matched by data, state, theme and width; the caption names any before source other than the target branch

#### Scenario: Surface added or removed

- **WHEN** a surface only exists on one side
- **THEN** a new surface shows the after image and a removed surface shows the before image

#### Scenario: Motion is essential

- **WHEN** a still cannot convey a transition or interaction
- **THEN** a short playable recording and a caption explaining what to watch appear inline; measurements alone are insufficient

#### Scenario: Visible text change needs visuals

- **WHEN** a task only fixes a typo or wording in text a user can see
- **THEN** it still carries a before and after group; the typo-scale verification exemption does not waive key visuals for user-visible text

#### Scenario: App changes need visuals or a reason by default

- **WHEN** a pull request changes any shipped file of a user-facing application, including native mobile UI, extension pages and Markdown the Web app renders as a page
- **THEN** it needs key visuals, or a specific n/a reason when nothing a user sees changes; file types the check does not recognize never let a change skip this

#### Scenario: An n/a reason conflicts with UI files

- **WHEN** Key visuals declares n/a but the change touches user interface files, or Key visuals declares n/a and also carries published groups
- **THEN** the result fails and asks for clarification

#### Scenario: A before and after pair shows two attachments

- **WHEN** a changed group names the same attachment as both before and after
- **THEN** the group fails as malformed

#### Scenario: Only GitHub-hosted media counts as rendered

- **WHEN** Key visuals links an attachment URL in text but displays an external image whose URL contains the same attachment id
- **THEN** the group is not verified, because readers do not see the uploaded attachment

#### Scenario: No visible surface

- **WHEN** a task changes no shipped file of a user-facing application, or changes only app logic and states a specific no-visual-effect reason
- **THEN** no media is required

### Requirement: Agents deliver and verify media before requesting review

Author agents SHALL deliver the evidence automatically under existing authorization, preferring the upstream repository when writable and supporting an existing writable public fork without upstream write access. Publication MUST NOT require opening Issues, creating another repository, committing media, adding privileges or asking a contributor to upload files by hand. A draft MAY stage delivery only after all pre-opening prerequisites, including applicable hands-on acceptance, have been satisfied. Agents MUST NOT request review, declare delivery complete or mark work ready until independent read-back verifies the current unwaived groups or a valid exception covers the gap.

#### Scenario: Public fork with Issues disabled

- **WHEN** the author can push only to the existing public fork and supplies cleared images and a recording
- **THEN** the author can deliver them automatically in the upstream PR, and a public reader can load the rendered images and play the recording without access to the author account

#### Scenario: Partial publication or unreadable media

- **WHEN** a PR URL exists but a group is incomplete or cannot be loaded by the intended reader
- **THEN** the agent attempts approved recovery without duplicating the PR or overwriting unrelated edits; unresolved failure stops readiness and is reported with the missing items and next decision

#### Scenario: Updated presentation

- **WHEN** a new revision changes what a group shows
- **THEN** the author replaces that group rather than appending a conflicting version and verifies the updated PR before requesting further review

### Requirement: A delivery waiver requires an independent maintainer decision

An agent SHALL NOT relax a delivery obligation because a method failed. A verification gap, caption, ordinary approval or author assertion MUST NOT waive visual delivery. Only a separate authorized human maintainer MAY explicitly waive named missing groups for a recorded reason on the current PR, head revision and visual declaration. The decision SHALL be attributable and revocable. It MUST NOT authorize unsafe publication, waive hands-on acceptance or convert unverified outcomes into success.

#### Scenario: Self-approval is refused

- **WHEN** an author asserts a waiver in the PR body or issues their own waiver request
- **THEN** the missing group remains outstanding

#### Scenario: Scoped waiver

- **WHEN** a different authorized maintainer grants an explicit waiver for one missing group
- **THEN** the result identifies the approver, decision, reason and scope and still checks every other group

#### Scenario: Exception ceases to apply

- **WHEN** the head or visual declaration changes, or the approving decision is edited, deleted or revoked
- **THEN** the previous decision no longer satisfies the missing group

### Requirement: Visual evidence is assessed independently of AI review

Task PRs, including forks, SHALL receive a `PR visual evidence` result for their current head and body independently of the AI review result. The result SHALL be **success** for verified delivery, justified non-applicability or a valid waiver, and **failure** for missing, stale or unloadable required media, uncertain applicability and check errors. A failure summary MUST say the pull request is not ready for human review, name each missing or broken group, and state the next action and who owns it. A check error MUST be distinguishable from missing media. The result is a required merge context for `dev` (see `release-branching`). It MUST report a terminal result on every pull request into `dev`: exempt promotion and sync-back pull requests and changes without a visible surface report success rather than no result, and a run that cannot finish MUST report failure. A missing result MUST be detected and reported as a failure with a recovery action, as the review gate watchdog does. The assessment MUST NOT run contributor code or expose privileged credentials to it. It SHALL check structure and availability, not certify design quality. Promotion and sync-back PRs SHALL be identified as exempt using trusted branch identities. Hotfixes remain task PRs.

#### Scenario: Hand-pasted media is asked to republish

- **WHEN** Key visuals shows images that were pasted by hand rather than published by the publishing command
- **THEN** the result fails and asks the author to republish, because pairs, roles and the head they show cannot be checked; a maintainer may still waive

#### Scenario: Missing required visuals fail visibly

- **WHEN** a non-draft task pull request requires before and after images and has neither
- **THEN** the pull request shows a failing `PR visual evidence` check whose summary says it is not ready for review, lists the missing groups, and says the author must supply them

#### Scenario: Passing review skip with empty visuals

- **WHEN** a fork PR has captions but no images and AI review is skipped
- **THEN** the visual result fails and identifies missing media regardless of a passing review gate, and the pull request cannot merge into `dev` until media is delivered or a maintainer waives it

#### Scenario: Questionable applicability

- **WHEN** a no-visual claim conflicts with presentation changes or the changed-file set is incomplete
- **THEN** the result fails with a request for clarification or reports an assessment error rather than silently accepting the claim

#### Scenario: Same-head changes and recovery

- **WHEN** the body, base, waiver, readiness or head changes while an older assessment is in flight
- **THEN** the result is recomputed from the latest state; an obsolete result cannot satisfy the new state and a check failure provides a recovery action

#### Scenario: Pull requests sharing a head keep separate results

- **WHEN** two open pull requests have the same head commit, such as a hotfix branch opened against `dev` and `beta`
- **THEN** each result names its pull request; readiness and the watchdog use only the results of that pull request

#### Scenario: The watchdog reports a missing result

- **WHEN** a non-draft pull request has no result for its current head and Key visuals section after a grace period, measured from the latest of the head commit, the pull request's creation and its last body or base edit
- **THEN** the watchdog reports a failure with a recovery action and re-evaluates readiness, so a label left by an earlier pass is removed; comments, labels and reviews do not restart the grace period

#### Scenario: Supplying the missing media recovers

- **WHEN** the author adds the missing images and they load
- **THEN** the next assessment reports success without a new commit
