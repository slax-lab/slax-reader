# Tasks

## 1. Rules

- [x] 1.1 Update `docs/DEFINITION-OF-DONE.md`: define blocking obstacles and excluded reasons, the ask-first rule, the four-part gap record, human-only scope narrowing, and that hands-on acceptance does not cover agent scenarios; align the Review section.
- [x] 1.2 Update the `REVIEW.md` compliance pass: a gap without a blocking obstacle is an Important Compliance finding; a gap with one keeps the human-decision treatment.
- [x] 1.3 Update the Test plan guidance in `.github/PULL_REQUEST_TEMPLATE.md`.
- [x] 1.4 Update `.rulesync/rules/overview.md`, run `pnpm agent:sync`, and commit the generated outputs.

## 2. Verification

- [x] 2.1 Run `pnpm agent:check` and `openspec validate --all --strict`.
- [x] 2.2 Check every remaining mention of declared gaps (`grep` for "declared gap" and "declared-gap") in the living rules, templates, and specs for consistency with the new rule; list active change records that still use the old wording without editing them (non-goal).
- [x] 2.3 Apply the revised `REVIEW.md` compliance pass to the recorded Web case from the proposal (gaps for the scenario walkthrough, themes, locale, and event payload) and to one legitimate gap from an active change, and record that the first yields Important findings and the second does not.
