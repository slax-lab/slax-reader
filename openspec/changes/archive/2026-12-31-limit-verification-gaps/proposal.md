# Proposal

## Why

The verification contract lets an author declare a gap — "X was not verified, because Y" — and the review policy may not flag a declared gap. Nothing constrains Y. An agent can therefore skip verification it is able to perform and still present a reviewable change, as long as it writes the skip down. In a recent Web change the author agent declared gaps for the delta-spec walkthrough, the dark and e-ink themes, the locale switch, and the event payload, although the running environment, a signed-in account, and seeded data were all available. The author's stated reasons were an extra round of work, and the human's hands-on acceptance was offered as cover for scenario coverage. The rule meant for verification an agent cannot perform became a way to skip verification it chose not to perform.

## What Changes

- Define when a gap is legitimate: only a blocking obstacle — verification needs something the author cannot obtain in the session under current authorization, such as a physical device, an account or credential the human has not provided, a paid or production operation, or external state that cannot be produced in a local or test environment.
- Name reasons that are never legitimate: time, effort, an extra round, setup work the author can do (starting services, seeding local data, switching theme or locale, capturing requests), coverage by automated tests, and coverage by the human's hands-on acceptance.
- Require the author to ask the human first when the human can remove the obstacle, and to keep the gap only when the human declines or cannot help.
- Require each gap to state what was not verified, the obstacle, what was attempted, and what would close it.
- Keep the human's ability to narrow verification scope, recorded as a user instruction; the author cannot waive verification on its own.
- Change the review treatment: a gap whose reason is not a blocking obstacle, or that names verification the author could perform in the recorded environment, is an Important Compliance finding. A gap that names a blocking obstacle keeps the current treatment: the human reviewer decides whether it blocks the merge.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `change-verification`: adds the blocking-obstacle requirement and tightens the running-environment, evidence-record, review-policy, and completion-claim requirements to use it. Human hands-on acceptance and its no-declared-gap rule are unchanged.

## Non-goals

- Changing the human hands-on acceptance procedure in `DESIGN.md` §10.2.
- Re-reviewing gaps declared in merged or open pull requests.
- Adding automated detection of illegitimate gaps beyond the review instructions.

## Impact

- `openspec/specs/change-verification/spec.md` (via this change's delta).
- `docs/DEFINITION-OF-DONE.md`, `REVIEW.md`, `.github/PULL_REQUEST_TEMPLATE.md`.
- `.rulesync/rules/overview.md` and its generated outputs (`AGENTS.md`, `CLAUDE.md`, and the other rulesync targets) via `pnpm agent:sync`.
- Documentation and policy only; no application code. The automated review reads `REVIEW.md` from the pull request head, so the stricter treatment applies to pull requests opened after this merges into their base.
