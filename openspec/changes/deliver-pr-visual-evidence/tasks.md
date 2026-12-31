# Tasks

## 1. Prove the fork path before dependent implementation

- [x] 1.1 Obtain explicit authorization for the public trial and cleanup. Record the target, draft scope, public fixture clearance and read-only checks showing a writable existing public fork with Issues off and no upstream push access. Stop if unavailable.
- [x] 1.2 Exercise only the minimal fork transport probe. Publish two matched synthetic pairs and a short silent recording in the approved upstream draft. Record the PR URL, rendered groups, four successful image loads, independent video playback and absence of repository, Issue, settings or Git-media changes beyond the approved draft and its source.
- [x] 1.3 Record the sanitized trial result and authorized cleanup in `validation.md`. If any precondition or observation fails, report a blocker and do not begin sections 2–6 without a new decision.

## 2. Deliver media from the author environment

- [x] 2.1 Add a preview-first `pnpm pr:visuals` command with manifest, pairing, provenance, public-data and target checks. Test invalid, unsafe and duplicate inputs cause zero writes.
- [x] 2.2 Implement the upload adapter for upstream writers and for public-fork authors (one transport, target chosen by access; see design decision 2). Test role selection, unsupported credentials, partial completion and bounded recovery without elevated access or duplicate PRs.
- [x] 2.3 Render captioned comparison, one-sided and motion groups. Test managed-region replacement preserves unrelated edits, rejects ambiguous input and refreshes changed groups on a new head.
- [x] 2.4 Verify raw and rendered PR media and independent loading after publication. Test broken links, incomplete uploads, rewritten URLs, unsafe destinations, non-media responses, playback failure and sanitized diagnostics. Confirm no readiness action on unresolved failure.

## 3. Assess delivery separately from automated review

- [x] 3.1 Implement applicability and group checks. Test that every shipped app file is in scope by default (native mobile UI, extension pages, rendered Markdown included) while tests, stories and developer files are not, complete and truncated diffs, renames, justified nonvisual changes, n/a claims that conflict with UI files or a published region, identical before and after attachments, conflicting claims, hotfixes, real promotions and fork branches with promotion-like names.
- [x] 3.2 Implement scoped maintainer decisions with an auditable link. Test wrong role, self-grant, bot, ordinary approval, different scope, changed head or body, edited/deleted comment, explicit revocation and a valid partial waiver.
- [x] 3.3 Add the `PR visual evidence` workflow and tested reporting logic. Test that missing media reports `failure` titled "Not ready for review" with the missing groups and owner, and that a check error is labelled as such. Confirm trusted code only, minimal permissions, no PR code, no changes to AI verdicts, and a terminal result on every pull request into `dev`, including sync-back and nonvisual ones.
- [x] 3.4 Exercise event ordering with same-head body edits, simultaneous updates, waiver events, draft transitions, closure, stale runs, fork skips and manual recovery. Verify an error never reports verified delivery.
- [x] 3.5 Extend the gate watchdog to `PR visual evidence`. Test that a pull request with no reported result gets a failure with a recovery action and a readiness re-evaluation, that a body or base edit restarts the grace period while other activity does not, and that drafts and closed pull requests are left alone.

## 4. Make readiness depend on visual evidence

- [x] 4.1 Move the readiness decision into one tested module run only by `pr-readiness.yml`; the review gate, the visual check and its watchdog dispatch it after reporting. Test both completion orders, stale heads, stale bodies, a failing visual result, a fork passing skip with passing visuals, a fork with no gate status yet, a stale gate failure after a reopen, and a fork with failing visuals.
- [x] 4.2 Replace `pr-review-readiness-reset.yml` with `pr-readiness.yml` on `pull_request_target` and `workflow_dispatch`, serialized per pull request, so it can write labels on forks; body edits reach it through the visual check's dispatch. Test that no PR code is checked out, that no other workflow can write labels, that it does not run on edits, and that a later evaluation corrects a stale label.
- [x] 4.3 Write `review-ready` instead of `ready-for-human-review` in `tooling/pr-readiness.mjs` and `pr-readiness.yml`; each evaluation removes the other rule's label during migration. Verify tests show only `review-ready` is added and the old label definition is not deleted.
- [x] 4.4 Qualify the fork skip in the specs and docs: automatic runs skip forks; an authorized `/review` runs one review of the current head. Test that a later fork push does not reuse the request.
- [x] 4.5 Keep the new readiness rule behind a repository variable that defaults to today's rule. Verify turning it on and off changes only the label decision.

## 5. Align author and reviewer guidance

- [x] 5.1 Update the PR template, Definition of Done and review policy. State that the typo-scale exemption covers running-environment verification only; user-visible text changes still need key visuals. Verify the four media cases, independent text evidence, non-applicability, prior acceptance and exception rules agree with the delta.
- [x] 5.2 Put the no-unilateral-downgrade obligation and procedure pointer in the Rulesync source. Regenerate with `pnpm agent:sync` and verify `pnpm agent:check` and the generated diff.
- [x] 5.3 Document advisory operation, the readiness rule and its switch, recovery, owner, rollback and later enforcement criteria in `docs/CI.md`. Note the cross-repository contract with the bridge and the deploy order.

## 6. Verify integration and hand off the observation period

- [x] 6.1 Replay sanitized historical content without new metadata: #934 (hand-pasted images) is asked to republish with `pnpm pr:visuals`; #939, #937, #898 and #833 report the specific missing groups. Test current-format equivalents including revision checks separately.
- [ ] 6.2 Run the finished publisher against authorized upstream-writer and fork cases. Record independent image and video checks, edit and retry behavior, a blocked case, and a scoped exception. Distinguish simulated workflow events from actual GitHub runs.
- [x] 6.3 Run relevant tooling and workflow tests, `openspec validate --all --strict`, `git diff --check` and local review per `REVIEW.md`. Record results, gaps and unverified external effects in `validation.md`.
- [ ] 6.4 After the check workflow is on `dev`, replay the 20 most recent pull requests into `dev`. Record each result and why. Stop if any result is a false failure; fix and rerun.
- [ ] 6.5 Add `PR visual evidence` to the `dev` entry of `.github/rulesets.expected.json` and update `docs/CI.md`. Hand the administrator the exact local apply step; verify the live ruleset and the next drift run show no drift.
- [ ] 6.6 Turn on the readiness rule and the new label only after `notify-fork-pull-requests` is deployed and the bridge reads both labels. Verify one fork and one same-repository pull request reach the label through real events.
- [ ] 6.7 After the bridge clears `legacyReadyLabels`, deprecate the old label: description `Deprecated: no longer used. Use review-ready.`, color gray, rename to `deprecated-ready-for-human-review`. Do not delete it. This is a live repository change; a maintainer runs it after confirming. Verify with `gh label list -R slax-lab/slax-reader --search ready` and that a closed pull request that had it still shows the renamed label.
