# Design

## Context

`openspec/specs/change-verification/spec.md` owns the normative rule. `docs/DEFINITION-OF-DONE.md` owns the evidence procedure, `REVIEW.md` the review treatment, `.github/PULL_REQUEST_TEMPLATE.md` the author prompt, and `.rulesync/rules/overview.md` the one-paragraph agent obligation that rulesync copies into `AGENTS.md`, `CLAUDE.md`, and the other targets. All five currently say a declared gap with a reason is acceptable and not a finding, without constraining the reason. `docs/DEFINITION-OF-DONE.md` already says to drive the exercise with an agent wherever an agent can operate the environment, but nothing connects that sentence to the gap rule.

## Decisions

### Legitimacy depends on capability, not cost

A gap is legitimate only when the author cannot obtain what the verification needs within the session and current authorization. Cost-based reasons are excluded because the author is the party that pays the cost and also decides whether to pay it, so a cost test has no external check. Capability is checkable: a reviewer can see whether the record shows a running environment, an account, and data, and whether the missing item is something the author could produce.

Alternative considered: keep the rule and rely on the human reviewer. Rejected because the reviewer sees only the written reason, and the current rule tells the automated review not to flag any declared gap.

### The human removes obstacles before a gap is declared

When a human can supply the missing item, such as signing in or providing an account, the author asks first. This keeps gaps for what is truly unavailable and records the human's answer as the reason.

### Only the human narrows scope

Disproportionate verification is real, for example a long load test for a copy change. The existing rule already records a user instruction that narrows the target; this change makes that the only way to skip agent-executable verification, so the waiver has an accountable owner.

### Hands-on acceptance does not cover agent scenarios

Hands-on acceptance answers whether the change matches design intent. It is not a systematic walk of the delta-spec scenarios, the theme and width matrix, or emitted events, so it cannot stand in for them.

## Risks / Trade-offs

- Stricter rules lengthen verification for UI changes, mainly theme, locale, and event checks. Accepted: these are required by `DESIGN.md` and the delta specs already.
- The automated review judges "could the author have performed it" from the written record. It can miss a gap disguised as an obstacle. The required fields (obstacle, attempt, closing condition) make such disguises easier for the human reviewer to spot.
