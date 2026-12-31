# Validation — deliver-pr-visual-evidence

## 1. Fork transport trial (tasks 1.1–1.3)

Date: 2026-12-31. Result: **passed**.

### Authorization and setup

- The change requester approved the public trial on 2026-12-31 and arranged a contributor to run it. Target: `slax-lab/slax-reader`, a disposable Draft PR from an existing fork, synthetic media only, closed after recording.
- Fixtures came from `tooling/fork-visual-probe-fixtures.sh`: four flat colour-block PNGs and a 3-second silent `testsrc2` H.264 MP4. No product screenshots, accounts or personal data.
- Scripts: `tooling/fork-visual-probe.mjs` at `ee15a803`, removed after the trial; `pnpm pr:visuals` is the only publisher. All GitHub calls went through the contributor's own `gh` session; no credential was shared.

### Preconditions (read-only preflight, exit 0)

| Check | Observed |
| --- | --- |
| Upstream permission of the contributor | `READ` |
| Fork | `liubo-unnoo/slax-reader`, public, fork of `slax-lab/slax-reader` |
| Fork Issues | disabled |
| Contributor permission on the fork | `ADMIN` |

The same preflight run from a maintainer account (upstream `ADMIN`) refused to continue, as designed: the role was not simulated.

### Publication

[Draft PR #983](https://github.com/slax-lab/slax-reader/pull/983) from `liubo-unnoo:visual-probe` to `dev`. Its only diff is one blank line in `README.md`. The temporary trial script `tooling/fork-visual-probe.mjs` (at `ee15a803`, since removed) ran once and exited 0; the finished `pnpm pr:visuals --publish` has not run live yet (section 2).

The contributor's `gh` uploaded each file to `uploads.github.com/user-attachments/assets` with the fork's repository id, then wrote the canonical `github.com/user-attachments/assets/<id>` URLs into the upstream PR body.

### Read-back (checked independently by the maintainer after the contributor's report)

| Check | Result |
| --- | --- |
| Rendered PR body | 4 `<img>` elements and 1 `<video>` element carry the 5 uploaded asset ids |
| Anonymous fetch (no GitHub credentials) | all 5 assets HTTP 200; 4 `image/png`, 1 `video/mp4` |
| Content identity | the 4 downloaded PNGs match the generated fixtures by SHA-256; the MP4 is H.264, 640×360, 3.000 s, 72 frames (bytes differ because the contributor generated it locally) |
| Signed-out browser (contributor, Chrome) | all four images shown, Before left and After right in both groups; the video played inline to 3.00 s |
| Side effects | fork issue count 0 before and after, branch list and settings unchanged, Issues still disabled, no media in Git |

### Conclusion and limits

An author without upstream write access can deliver images and a playable recording inline in an upstream PR from an existing public fork with Issues disabled. No new repository, Issue, branch for media, setting change or manual upload was needed. Sections 2–6 may proceed.

- The upload endpoint is undocumented in the GitHub REST description; the adapter stays isolated (design decision 2).
- Asset lifetime after fork or account deletion was not tested; the text record remains the durable evidence.
- One contributor and one fork were exercised.

### Cleanup

The trial PR is closed without merging. Uploaded assets cannot be deleted through closure; they contain synthetic data only.

## 2. Implementation checks (tasks 2–5, 6.1, 6.3)

Date: 2026-12-31.

### Commands

- `pnpm test:ci` → 280 tests, 280 pass. It now includes the visual evidence check, the publisher, the shared format module, readiness and the readiness workflow tests.
- `pnpm agent:sync` regenerated `AGENTS.md` and `CLAUDE.md` from `.rulesync/rules/overview.md`; `pnpm agent:check` → rulesync up to date, OpenSpec 233 passed, gh-aw workflows match their sources.
- `openspec validate --all --strict` → 233 passed, 0 failed. `git diff --check` clean.
- `pnpm api -- test test/script/rootCommands.test.ts` → 8 pass; the root script contract now lists `pr:visuals`.
- Twelve review rounds (a local pre-push review, a maintainer review and the automated PR reviews) found 30 Important issues. Twenty-nine were fixed with tests or recorded design decisions. One was disproved: the collaborator permission endpoint needs only Metadata read, shown by run 52985445336. Round twelve: readiness read only the latest check run per name, which could belong to another pull request on the same head; it now reads all runs. Round eleven: results were keyed by head and fingerprint only, so two pull requests on one head commit shared them; the key now carries the pull request number. Round ten: narrowing workflow permissions dropped `issues: read` from the gate and the visual check; a new test helper (`tooling/github-token-scopes.mjs`) maps every recorded API call to the token scope it needs and fails when a workflow does not grant it (checked by removing the permission: both tests fail); rendered attachment URLs must match the exact shapes seen live. Root-cause fixes after round nine: the readiness label now has one writer (`pr-readiness.yml`), because four writers with re-read guards kept racing; a stale gate failure keeps its state, so a reopen cannot clear it; every shipped app file needs visuals or an n/a reason, because an extension allowlist kept missing surfaces (native mobile UI, extension HTML, rendered Markdown); the watchdog reads body edits from GraphQL `lastEditedAt`, after checking live that the REST timeline has no body-edit event (#984) and that `BaseRefChangedEvent` is reported (#763). Earlier rounds: the check counted an external image whose URL embedded an attachment id as rendered; a first-time fork stayed unlabelled while its review run awaited workflow approval; Markdown content pages under `apps/web/open_docs` and `apps/web/docs` were not a visible surface; an editing tool truncated two long lines in `docs/CI.md` and the readiness requirement; the watchdog's grace period moved on any activity and ignored edits on pull requests without a result; the watchdog posted a failure but left a stale readiness label; a base change during an assessment did not stop its report. Round three: a failing attachment reused by several groups marked only the last one broken; waivers were not re-read before reporting; a cached upload that failed read-back was reused on every retry; upstream writers use the same upload adapter as forks, now recorded as design decision 2 rather than a silent divergence. Earlier rounds: a draft-time gate skip counted for readiness; workflow-level concurrency let a skipped comment run displace a pending one; the reset workflow lacked `contents: read` for its checkout; the visual workflow lacked `statuses: read` for readiness; readiness ignored a close or draft conversion during evaluation; the watchdog accepted an old result after a same-head body edit.

### Historical replay (task 6.1)

Read-only replay of real pull request bodies and file lists, stored as sanitized fixtures in `tooling/fixtures/pr-visual-evidence/` and run without network by `tooling/pr-visual-evidence.test.mjs`. A live read-only replay against GitHub, with writes blocked, gave the same results.

| PR | Expected | Result |
| --- | --- | --- |
| #934, hand-pasted before/after | republish | failure, key visuals not published with `pnpm pr:visuals` |
| #939, fork, captions without images | fail | failure, key visuals missing; names both described groups |
| #937, removed surface without a before image | fail | failure, key visuals missing |
| #898, measurements instead of a recording | fail | failure, key visuals missing |
| #833, text only | fail | failure, key visuals missing |
| #983, trial PR, one blank line in README | not applicable | success, no visible surface |

Current-format equivalents (managed region with group markers, stale head, broken asset, redirect to a disallowed host, waivers) are covered by unit tests with injected GitHub and media fakes.

### Publisher (tasks 2.1–2.4)

- Preview runs against real pull requests made zero writes: #983 (closed, no Key visuals section) and #981 (not a draft, Key visuals says n/a) both exited 2 with the reason.
- The anonymous media probe, run on the #983 assets, returned `ok` for the PNG and the MP4, `non-media` when the MP4 was checked as an image, and `missing` for a made-up id.
- The rendered-HTML parser found all four image ids and the video id in #983.

### Verification gaps

**Live runs of the new workflows.**
- Not verified: real runs of `PR visual evidence`, `pr-readiness.yml` and the watchdog's `visual-evidence` job. They run only from the default branch.
- Obstacle: `pull_request_target`, `issue_comment` and `schedule` workflows run only from the default branch, and merging to `dev` needs human review and approval.
- Attempted: every event shape was exercised with injected GitHub fakes; the decision logic was replayed read-only against six real pull requests; the workflows were checked statically for PR text reaching `run:` and for checkouts of PR code.
- Closes it: task 6.4 after merge.

**Live `pnpm pr:visuals --publish`.**
- Not verified: a real publish through the finished command, for an upstream writer and for a fork author.
- Obstacle: it writes public attachments and edits a draft pull request in `slax-lab/slax-reader`, which needs explicit authorization; the fork case also needs a contributor's own session.
- Attempted: preview runs against real pull requests (zero writes); the anonymous media probe and the rendered-HTML parser against the #983 assets; the same upload endpoint already proven by the fork trial in section 1.
- Asked: on 2026-12-31 the human was told this step needs their authorization of a draft target; it is planned as a post-merge step (task 6.2) and no authorization has been given yet.
- Closes it: task 6.2, once the human authorizes a draft target.

### Rollout state

`READINESS_RULE` is unset, so the readiness label behaves as before until task 6.6. This is a staged rollout, not a gap.
