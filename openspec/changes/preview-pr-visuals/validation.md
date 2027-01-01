# Validation — preview-pr-visuals

## 1. GitHub behavior trial (step 0 of the PR visual evidence rebuild)

Date: 2027-01-01. Sandbox: [slax-lab/pr-automation-sandbox](https://github.com/slax-lab/pr-automation-sandbox), public, default branch `dev`, no secrets, synthetic data only. Its Actions settings match `slax-lab/slax-reader`: default workflow token `read`, fork approval `first_time_contributors`, Issues on, forking allowed.

Accounts: a maintainer account (upstream `ADMIN`) and a new outsider account with no organization membership (`read` on both repositories, no merged pull request). No credential left either account's local `gh` session.

Probe workflows (`probe-perms-target.yml`, `probe-perms-pr.yml`, `probe-dispatch.yml`, `probe-events.yml`, `probe-checks.yml`) live on the sandbox default branch. Each permission job called every API the publisher, the visual check and readiness plan to use, and recorded the HTTP status and the `x-accepted-github-permissions` header.

Trial pull requests: [#1](https://github.com/slax-lab/pr-automation-sandbox/pull/1) and [#2](https://github.com/slax-lab/pr-automation-sandbox/pull/2) (same repository, same head), [#3](https://github.com/slax-lab/pr-automation-sandbox/pull/3) (fork by the maintainer), [#4](https://github.com/slax-lab/pr-automation-sandbox/pull/4) (fork by the outsider, fork Issues disabled).

### 1.1 `pull_request_target` is blocked by default in public repositories

- Observed: the first `pull_request_target` runs in the sandbox ended `startup_failure` with no jobs (runs 53070810556, 53071021149, 53071176412). `workflow_dispatch` and `pull_request` runs of the same files succeeded.
- Cause: since 2026-12-02 GitHub blocks `pull_request_target` in public repositories unless an Actions event policy allows it ([GitHub changelog](https://github.blog/changelog/2026-11-02-pull_request_target-blocked-by-default-december-2/)).
- `slax-lab/slax-reader` has one repository policy, `allow pull_request_target` (id 20397, created 2026-12-03), that allows the event only for `api-deploy.yml`, `web-deploy.yml` and `promotion-gate.yml` (`GET /repos/slax-lab/slax-reader/actions/policies/20397`).
- After a policy of the same shape was added in the sandbox for the probe files (policy 45074), `pull_request_target` ran (run 53071472553).
- Consequence: any new `pull_request_target` workflow in `slax-reader` (the visual check, readiness) must be added to policy 20397, or it fails at startup and reports nothing. The [#984](https://github.com/slax-lab/slax-reader/pull/984) design did not include this step. Editing the policy is a live repository setting change.

### 1.2 Token permissions per API call

Same results for `pull_request_target` on a same-repository PR, on a maintainer fork and on an outsider fork, and for `pull_request` on a same-repository PR. On fork `pull_request` runs every write returned 403 whatever the job requested.

| Call | Passes with | Accepted header |
| --- | --- | --- |
| `GET` repo, pull, pull files, reviews, issue, comments, events, timeline, commit, status, check runs, collaborator permission, labels, actions runs; GraphQL | any job, including `permissions: {}` | `pull_requests=read`, `issues=read`, `contents=read`, `checks=read`, `statuses=read`, `actions=read` or `metadata=read` |
| `POST /check-runs` | `checks: write` only | `checks=write` |
| `POST /statuses/{sha}` | `statuses: write` only | `statuses=write` |
| Add or remove a label on a PR (`/issues/{n}/labels`) | `pull-requests: write` only; `issues: write` alone is 403 | `issues=write; pull_requests=write` |
| Add a label that does not exist yet | `pull-requests: write`; GitHub creates the label | same |
| Create or delete a repository label | `pull-requests: write` or `issues: write` | same |
| `POST /actions/workflows/{f}/dispatches` | `actions: write` only | `actions=write` |

Limits: reads succeed with an empty permission set because both repositories are public; a test that narrows read permissions cannot be confirmed here. `POST /check-runs` with a user token returns 403 `You must authenticate via a GitHub App`, so only workflows can report check runs.

### 1.3 Events

| Question | Observed |
| --- | --- |
| Can `GITHUB_TOKEN` start `workflow_dispatch`? | Yes. Runs on `refs/heads/dev` at the default-branch head, `actor` and `triggering_actor` `github-actions[bot]` (runs 53071493451, 53071526173, 53073375561, the last from the outsider fork PR). |
| Do labels added by `GITHUB_TOKEN` start `pull_request_target: labeled`? | No. Only the maintainer's manual label started `probe-events.yml` (run 53072052706). No workflow can chain on a label the automation writes. |
| Do body edits appear in REST? | No. `issues/{n}/events` and `issues/{n}/timeline` list only `labeled`, `unlabeled`, `committed`; GraphQL `timelineItems` has no edit item either. |
| Where do body edits appear? | GraphQL `lastEditedAt`, `editor` and `userContentEdits`; the `pull_request_target: edited` payload carries `changes.body.from`, and a title edit carries `changes.title`. |
| Outsider fork, first contribution | `pull_request` waits as `action_required` (run 53073351801); `pull_request_target` runs at once (run 53073351756). After maintainer approval the `pull_request` run succeeded with a read-only token. |

### 1.4 Check runs and shared heads

- Two check runs with the same name on one commit: the default list (`filter=latest`) returned only the newer (`pr:1:n2`); `filter=all` returned both (run of `probe-checks.yml`).
- PR #1 and PR #2 shared a head commit and showed the same 35 check rollup entries.
- The `pull_requests` field of a check run is not a reliable owner: a run created for PR #2 listed only PR #1. A result must carry its PR number itself, for example in `external_id`.

### 1.5 Concurrency

Four dispatches into one group with `cancel-in-progress: false`, two seconds apart, each sleeping 45 s: the first ran, the second and third were cancelled while pending, the fourth ran after the first. GitHub keeps at most one pending run per group. Queued runs are not all executed, so each run must decide from live state, not from its event payload.

### 1.6 Attachments

| Case | Observed |
| --- | --- |
| Maintainer, `gh pr edit --body-file --attach` (gh 2.105.0) | Image references `./before.png` were rewritten in place. The video line `./motion.mp4` was left unchanged and the video URL was appended at the end of the body, outside the Key visuals section. |
| Outsider, `gh pr edit --attach` | Refused before upload: `attaching files requires write access to the repository`. |
| Outsider, `POST uploads.github.com/user-attachments/assets` with the upstream repository id | 404 |
| Outsider, same endpoint with the fork repository id | 201 for two PNGs and one MP4; the outsider then set the upstream PR body with `PATCH /pulls/4` |
| Maintainer, same endpoint with the upstream repository id | 201 |
| Rendered HTML | `<img>` and `<video>` with `src` on `private-user-images.githubusercontent.com/<uploader user id>/<n>-<asset id>.<ext>` |
| Anonymous read of `github.com/user-attachments/assets/<id>` | 302 to `github-production-user-asset-6210df.s3.amazonaws.com`, then 200 with `image/png` or `video/mp4` |
| Anonymous read right after upload | One of three fork assets returned 404 for about 20 s after the body edit, then 200 on every later read; the uploader could read it at once |

Side effects: the outsider fork kept Issues disabled with 0 issues. No media entered Git.

### 1.7 Facts from the handoff, rechecked

| Handoff fact | Result |
| --- | --- |
| Collaborator permission works with Metadata read | Confirmed (`metadata=read`, 200 with `permissions: {}`) |
| REST timeline does not record body edits; GraphQL `lastEditedAt` does | Confirmed |
| Check runs default to `filter=latest` | Confirmed |
| PRs sharing a head share check runs; key by PR number | Confirmed; `pull_requests` on a check run is not enough |
| Labels need `pull-requests: write`; creating the label object needs `issues: write` | Partly wrong: creating a label also works with `pull-requests: write` alone |
| `pull_request_target` runs from the default branch | Confirmed, and it now also needs an allowing Actions event policy (1.1) |

### Sandbox state

The sandbox, its probe workflows, policy 45074, the two forks and PRs #1–#4 stay open for the later steps. They hold synthetic data only.
## 2. Implementation checks (tasks 2–4)

Date: 2027-01-01.

### Requested outcome

An author can check a key visuals manifest against a real pull request and see the exact region the publisher will write, with no write to GitHub. Result: **verified** for the preview. Publishing is out of scope (change `publish-pr-visuals`).

### Commands

- `pnpm test:ci` → 176 tests, 176 pass. It now includes `tooling/pr-visuals-format.test.mjs` and `tooling/pr-visuals.test.mjs` (64 tests together).
- `pnpm api -- test test/script/rootCommands.test.ts` → 8 pass; the root script contract lists `pr:visuals`.
- `pnpm exec openspec validate --all --strict` → 234 passed, 0 failed.
- `git diff --check` → clean.

### Running-environment exercise

Real `gh` session of a maintainer account, real pull request bodies, a manifest with one `changed` group (two synthetic PNGs) and one `motion` group (a 2-second synthetic MP4). `updated_at` of each pull request was read before and after each run.

| Target | Exit | Result | `updated_at` |
| --- | --- | --- | --- |
| [sandbox #2](https://github.com/slax-lab/pr-automation-sandbox/pull/2), body with an earlier region | 0 | `region: replace`, two groups `add` | unchanged |
| [sandbox #4](https://github.com/slax-lab/pr-automation-sandbox/pull/4), outsider fork | 0 | `region: replace` | unchanged |
| [sandbox #1](https://github.com/slax-lab/pr-automation-sandbox/pull/1), body without Key visuals | 1 | refused: no `## Key visuals` heading | unchanged |
| [slax-reader #981](https://github.com/slax-lab/slax-reader/pull/981), template body | 0 | `region: create` | unchanged |
| manifest with the same file as before and after | 1 | refused before any GitHub read | — |
| `--publish` | 2 | refused: not available yet | — |

Byte check on the real bodies of [#981](https://github.com/slax-lab/slax-reader/pull/981), [#989](https://github.com/slax-lab/slax-reader/pull/989) and [#958](https://github.com/slax-lab/slax-reader/pull/958): the text before and after the planned region is a prefix and a suffix of the original body; the only added bytes are two blank-line separators; planning the same region again gives the same body.

### Substituted dependencies

- Media files are synthetic, generated locally.
- Unit tests replace GitHub with a fake that answers reads only and records every call.

### Not verified

- Nothing is uploaded, so the placeholder attachment ids in the preview are not real assets. Upload and read-back belong to `publish-pr-visuals`.

### Package versions

Root tooling only: no CLI, Extension or Mobile logic, shipped asset, dependency or package output changes, so no application version increment applies.
### Local pre-push review (task 4.3)

An independent reviewer agent ran the three `REVIEW.md` passes on the uncommitted diff, read-only, with probe scripts against the modules.

| Finding | Pass | Class | Resolution |
| --- | --- | --- | --- |
| A line starting with three backticks and closing them on the same line was taken for a fence; the real region became invisible and a second region was created | Bugs | Important | Fence opener follows CommonMark (no backtick in a backtick info string); test added |
| A marker or manifest `kind` of `constructor` or `toString` threw instead of reporting | Bugs | Important | Kind table has no prototype and lookups use own properties; tests added |
| A multi-line template comment containing `## `, or a comment that never closes, placed the region where the reader then refused it | Bugs | Important | Lines of a multi-line comment are inert; the comment skip stops at the section end; `planBody` re-scans its output and returns an error instead of a body the reader would refuse; tests added |
| Design §6 claimed tests that did not exist | Compliance | Important | §6 rewritten to what is implemented and tested; display checks moved to the later check |
| No evidence trail | Compliance | Important | Already resolved when the review finished: section 2 above was written in parallel |
| Indented (1–3 spaces) headings and 4-space indented code were misread | Bugs | Nit | Fixed; tests added |
| Markers in indented code counted | Bugs | Nit | Fixed; test added |
| Any `ftyp` brand passed as MP4 | Bugs | Nit | Only MP4 brands accepted; test added |
| Tasks unchecked | Compliance | Nit | Ticked |
| Byte-preservation tests were weak | Bugs | Nit | Added CRLF without trailing newline, last-section and subheading cases that compare raw bytes |

Accepted without change: a setext heading (`Test plan` over `---`) does not end the Key visuals section. The PR template uses `##` headings only, and a misplaced region is caught by the re-scan or by the author in the preview output.

After the fixes, the reviewer's own probe scripts were rerun: every Important case now gives the correct result.
### Automated PR review, round 1

[PR Review run 53093367795](https://github.com/slax-lab/slax-reader/actions/runs/53093367795) on head `b205c3f`.

| Finding | Pass | Class | Resolution |
| --- | --- | --- | --- |
| The spec said one to three groups, but the command accepted more with `extraGroupsReason`, and non-string reasons counted | Compliance | Important | Spec and design now state the template's rule (more groups with a stated reason); the reason must be a non-empty string; test added |
| `--repo ../..` passed argument checks | Security | Nit | Dot-only owner or name segments refused; test added |
| Inline code `<!--` opened a comment | Bugs | Nit | Comment detection ignores inline code spans; test added |
| A caption containing `pr-visuals:` passed validation and failed later | Bugs | Nit | Caption fields reject that text; test added |
### Automated PR review, round 2

[PR Review run 53094306630](https://github.com/slax-lab/slax-reader/actions/runs/53094306630) on head `440a264`: no Important findings; `PR review gate` passed.

| Finding | Pass | Class | Resolution |
| --- | --- | --- | --- |
| A body that mentions a marker in prose, inline code or a 2-space nested list was refused | Bugs | Nit | Only lines that start with a `<!-- pr-visuals:` comment are markers; design §6 updated; test added. Preview of #999's own body, which mentions both markers in inline code, now plans `create` with `updated_at` unchanged |
| Caption text `pr-visuals:` | Bugs | Nit | Already fixed in round 1; the comment was carried over from the earlier head |
### Automated PR review, round 3

[PR Review run 53095316353](https://github.com/slax-lab/slax-reader/actions/runs/53095316353) on head `06edf85`: no Important findings; `PR review gate` passed.

| Finding | Pass | Class | Resolution |
| --- | --- | --- | --- |
| A marker line inside an inline code span that crosses a line break is read as a marker | Bugs | Nit | Not fixed: the case needs a standalone marker line inside a multi-line code span, which a PR body does not hold by accident, and handling it means a multi-line inline-code parser. The publisher's re-read stops before a write if the region does not read back as planned. Answered on the pull request |
