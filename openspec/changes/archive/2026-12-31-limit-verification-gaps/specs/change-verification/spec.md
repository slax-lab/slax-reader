## ADDED Requirements

### Requirement: Verification gaps are limited to blocking obstacles

A verification gap SHALL be declared only for a blocking obstacle: the verification needs something the author cannot obtain in the session under current authorization, such as a physical device or platform the author cannot operate, an account, credential, or access the human has not provided, a paid or production operation outside current authorization, or external state that cannot be produced in a local or test environment. Time, effort, an additional round of work, setup the author can perform (starting services, seeding local or test data, switching themes or locales, resizing viewports, capturing network requests or event payloads), coverage by automated tests, and coverage by the human's hands-on acceptance SHALL NOT be reasons for a gap. When the human can remove the obstacle, the author SHALL ask the human before declaring the gap and SHALL keep the gap only if the human declines or cannot help. Each gap SHALL state what was not verified, the obstacle, what the author attempted, and what would close the gap. The human MAY narrow verification scope; the record SHALL cite that instruction, and the author SHALL NOT narrow scope on its own. Human hands-on acceptance judges design intent and SHALL NOT substitute for agent verification of scenarios the author can exercise.

#### Scenario: Verification the author can perform is not a gap

- **WHEN** the running environment, account, and data needed to exercise a scenario, theme, locale, or event payload are available or can be prepared by the author
- **THEN** the author exercises it before the pull request opens and does not declare it as a gap

#### Scenario: A real obstacle is declared with its evidence

- **WHEN** verification needs a device, credential, paid operation, or external state the author cannot obtain
- **THEN** the record names what was not verified, the obstacle, what was attempted, and what would close the gap

#### Scenario: The human can remove the obstacle

- **WHEN** the obstacle is something the human can provide, such as signing in, supplying an account, or starting a device
- **THEN** the author asks the human first and declares the gap only if the human declines or cannot help, recording that answer

#### Scenario: The human narrows the scope

- **WHEN** the human instructs the author to skip a verification
- **THEN** the record cites that instruction instead of declaring a gap on the author's own judgment

#### Scenario: Hands-on acceptance is offered as scenario coverage

- **WHEN** the author cites the human's hands-on acceptance as the reason a delta-spec scenario was not exercised
- **THEN** the reason is not a blocking obstacle and the scenario still needs agent verification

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
- **THEN** the evidence includes screens across the themes, responsive widths, and recorded states that `DESIGN.md` requires, attached as pull request media

#### Scenario: UI-visible change is accepted hands-on before its pull request

- **WHEN** a behavior change alters UI presentation or user-facing interaction and its implementation and agent-driven verification are complete
- **THEN** the agent hands the human a running environment and the acceptance checklist, the human exercises the change hands-on and confirms it matches intent — any requested adjustments implemented and re-verified first — and only then is the pull request opened

#### Scenario: Mobile behavior change requires native acceptance

- **WHEN** a behavior change affects the mobile app
- **THEN** acceptance is exercised on real Android/iOS targets, and unit, host, or browser checks alone do not establish it

### Requirement: Verification evidence is recorded and travels with the change

For a behavior change, the verification SHALL be recorded in `openspec/changes/<change-id>/validation.md`: what was run (commands and results), what was exercised in the running environment, and each declared gap with what was not verified, the blocking obstacle, what was attempted, and what would close it. The pull request body SHALL follow the repository pull request template — every section present, no free-text replacement — and its Test plan section SHALL summarize the verification, linking `validation.md` when the details live there.

#### Scenario: Behavior-changing pull request carries its evidence

- **WHEN** a behavior-changing pull request is opened
- **THEN** its body follows the repository template and its Test plan states how the change was verified, linking `validation.md` when the details live there

#### Scenario: Partial verification is declared, not hidden

- **WHEN** part of the behavior could not be verified because of a blocking obstacle
- **THEN** `validation.md` names what was not verified, the obstacle, what was attempted, and what would close the gap, and the Test plan says so

#### Scenario: Human acceptance is recorded

- **WHEN** a UI-visible change completes human acceptance
- **THEN** `validation.md` records who accepted, on what date, and which adjustments were made during acceptance

### Requirement: Review policy enforces the evidence contract

The repository review policy SHALL treat a behavior-changing pull request as an Important compliance finding when its body drops the template's Test plan section, carries an empty evidence trail, presents evidence that contradicts observable facts (for example claiming a check that CI shows failing), or declares a gap whose reason is not a blocking obstacle or names verification the author could perform in the recorded environment. The existing merge gate thereby blocks the pull request. A pull request that declares a gap for a blocking obstacle, with the record the gap requirement asks for, SHALL NOT be flagged for that declaration; whether the gap is acceptable is the human reviewer's decision.

#### Scenario: Missing evidence trail blocks the merge

- **WHEN** a behavior-changing pull request's body lacks the Test plan section or the section carries no evidence
- **THEN** the automated review reports an Important compliance finding and the merge gate fails for that head

#### Scenario: Declared gap is not a finding

- **WHEN** a pull request declares "X was not verified, because Y" where Y is a blocking obstacle and the record states what was attempted and what would close the gap
- **THEN** no Important finding is reported for that declaration, and a human reviewer decides whether the gap blocks the merge

#### Scenario: Gap without a blocking obstacle is a finding

- **WHEN** a declared gap's reason is time, effort, an extra round, setup the author could do, automated-test coverage, or the human's hands-on acceptance, or the recorded environment shows the author could have performed the verification
- **THEN** the automated review reports an Important compliance finding

#### Scenario: Evidence contradicting facts is a finding

- **WHEN** a pull request claims a verification that observable facts contradict (for example a green check that CI shows red)
- **THEN** the automated review reports an Important compliance finding

### Requirement: Review checks completion claims against outcome evidence

Reviewers SHALL compare completion claims with the requested outcome and its evidence.
A success claim supported only by a narrower check, an intermediate state, or a declared gap SHALL be an Important Compliance finding.
An accurate partial result whose gaps are blocking obstacles SHALL retain the existing review treatment.
This requirement SHALL NOT weaken human hands-on acceptance or release rules.

#### Scenario: A substituted state is presented as the completed outcome

- **WHEN** the author claims the requested outcome using evidence of a substituted or intermediate state
- **THEN** the reviewer reports an Important Compliance finding

#### Scenario: A partial result states its limits

- **WHEN** the record verifies one outcome and explicitly leaves another unverified because of a blocking obstacle
- **THEN** the reviewer does not treat that accurate limitation as a false completion claim
