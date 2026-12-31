# Validation

## Requested outcome

A declared gap can no longer stand in for verification the author could perform, and review flags such a gap, while a gap for a real blocking obstacle keeps its current treatment. Result: **verified** for the written policy by a review dry run on two recorded cases; the automated review's behavior under the new `REVIEW.md` is observed only after this merges, because it reads the policy from each pull request's head.

## Checks

- `pnpm agent:sync`: regenerated `AGENTS.md` and `CLAUDE.md` from `.rulesync/rules/overview.md`.
- `pnpm agent:check` (rulesync doctor and drift, `openspec validate --all --strict`, gh-aw drift): passed, 230 items.
- Wording sweep for "declared gap", "declared-gap", "declare the gap", "agent-verification gap", and "not verified and why" across the living rules, templates, and specs (`AGENTS.md`, `CLAUDE.md`, `.rulesync/`, `DESIGN.md`, `REVIEW.md`, `docs/`, `.github/`, `openspec/specs/`): every remaining use falls in one of three groups: the unchanged hands-on acceptance rule (`DESIGN.md` §10.2, `docs/DEFINITION-OF-DONE.md`, `agent-rule-governance`, and the rulesync paragraph in `AGENTS.md`, `CLAUDE.md`, `.rulesync/rules/overview.md`); the revised rule itself (`REVIEW.md` compliance pass); or the living `change-verification` spec that this change's delta replaces at archive. Two further lines in `REVIEW.md` and `docs/DEFINITION-OF-DONE.md` were aligned. Active change records are outside this sweep: 5 active changes (`add-web-reader-article-context`, `identify-cli-user-agent`, `keep-snapshot-panel-shortcut-in-panel-inputs`, `open-collection-links-in-new-tab`, `skip-site-level-og-title`) still use "declared gap" for agent-executable verification in their `tasks.md` or `validation.md`. They are left unchanged because re-reviewing gaps in open or merged work is a non-goal; they become subject to the new rule when their pull requests are reviewed after this merges.

## Review dry run

The revised `REVIEW.md` compliance pass was applied by hand to two recorded gap sets.

| Case | Gap and stated reason | Result under the new pass |
| --- | --- | --- |
| Reading calendar redesign, first draft of its `validation.md` (before it was corrected in its own pull request) | Delta-spec walkthrough not run; human hands-on acceptance cited as coverage | Important: hands-on acceptance is an excluded reason |
| Same | Dark and e-ink themes and the locale switch not checked | Important: theme and locale switching are setup the author can perform; the record shows a running Web, a signed-in account, and seeded data |
| Same | `reading_heatmap_hide_button` payload not captured from `/events` | Important: capturing event payloads is excluded setup, and the local API was running |
| `identify-cli-user-agent`, `validation.md` | Save source `cli` not checked in a running API: needs secret configuration the agent may not read; the human declined adding the check; classifier checked in isolation; production event data will confirm | Not a finding: credential outside authorization, the human was asked, and the record states what was attempted and what closes it |

The first case yields the intended Important findings and the second does not, so the rule separates verification that was skipped from verification that was blocked.

## Gaps

- The automated review running the new `REVIEW.md` on a live pull request was not observed. Obstacle: the review reads `REVIEW.md` from each pull request's head, so it cannot run the new policy against another pull request until this change is in that pull request's base. Attempted: the manual dry run above. Closes when the first behavior-changing pull request opened after merge is reviewed.
