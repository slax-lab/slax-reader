# Tasks

## 0. Sequencing

- [x] 0.1 After `preview-pr-visuals` merges and is archived, rebase this branch on `origin/dev` and rebase this delta on the archived spec.

## 1. Publisher

- [x] 1.1 Add the upload adapter and the push-access check, with tests from the recorded trial responses (201 with the upstream id, 404 for an outsider).
- [x] 1.2 Add the body re-read and region edit, with tests for an unchanged outside text and a concurrent body change.
- [x] 1.3 Add read-back and the anonymous probe, with tests for the delayed 404, a disallowed redirect host, a non-media response, an external image carrying an attachment id, and one failing asset shared by several groups.
- [x] 1.4 Add local upload state, with tests that passed uploads are reused and failed ones are not.

## 2. Guidance

- [x] 2.1 Update the PR template, `docs/DEFINITION-OF-DONE.md` and `docs/LOCAL-SETUP.md` to name `pnpm pr:visuals` and the fork statement.

## 3. Verification

- [x] 3.1 Run `pnpm test:ci`, `openspec validate --all --strict` and `git diff --check`.
- [x] 3.2 Publish to a sandbox pull request: two image groups and one recording render in the region, outside text unchanged, anonymous reads pass, a rerun reuses uploads. Run once as the outsider account and record the refusal.
- [x] 3.3 With the change requester's approval, publish once to this change's own draft pull request in `slax-lab/slax-reader` and record the result.
- [x] 3.4 Run the local pre-push review from `REVIEW.md` and record it.
