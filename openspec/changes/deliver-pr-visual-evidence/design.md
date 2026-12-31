# Design

## Context

See [proposal](proposal.md) and [verification delta](specs/change-verification/spec.md). The existing template specifies captions and group types; the [original design](../archive/2026-10-28-present-key-ux-visuals/design.md#d8--no-image-presence-enforcement) deliberately avoided checking presence. The automatic fork skip in `agentic-pr-review` is intentional; maintainers request fork reviews with `/review`. The readiness label is not a merge permission. This change renames it from `ready-for-human-review` to `review-ready` and stops writing the old name; the old label definition is kept. Today it excludes forks because the [reset workflow](../../../.github/workflows/pr-review-readiness-reset.yml) receives a read-only token on fork events and cannot drop a stale label. The [notification bridge](https://github.com/slax-lab/slax-notify-bridge) announces human review when the label appears.

## Goals / Non-Goals

**Goals:** one author command, the same readable PR layout for both permission paths, and an independent result even if someone bypasses that command.

**Non-goals:** no shared service, credential provisioning, fork settings change, automatic fork reviews, changes to the bridge in this repository, or attempt to infer visual correctness from image counts. App-specific tooling still captures the content.

## Decisions

### 1. Prove existing-fork delivery before building the workflow

[GitHub CLI targets the base repository](https://github.com/cli/cli/blob/v2.108.0/pkg/cmd/pr/create/create.go#L537-L543), but [the upload itself takes a repository ID](https://github.com/cli/cli/blob/v2.108.0/internal/attachments/client.go#L105-L150). [A working example](https://github.com/dannyvfilms/Floppy/pull/1437) uses a public fork. Its Issues setting was enabled at inspection; neither that example nor the client source proves the disabled-Issues case or video playback. The endpoint is not listed in the [GitHub REST description](https://github.com/github/rest-api-description/blob/main/descriptions/api.github.com/api.github.com.json).

Obtain separate approval for a named public test target, existing fork, authorized contributor session, draft creation or edit, synthetic media and cleanup. Do not request credentials in conversation. Confirm effective no-push on upstream, push on the fork, public visibility, actual fork relationship and disabled Issues. Do not simulate the role with an upstream writer. Use only the minimal transport probe until the trial passes.

Publish two matched pairs and a short silent recording of a synthetic interaction on the draft. With a separate unauthenticated browser verify four loaded images under their captions and actual video playback after publication. Confirm no side issue, extra PR, Git media, settings or access changes. Record sanitized evidence and disposition; close only an approved disposable draft. Removing a reference is not proof of media deletion. If unavailable or unsuccessful, stop and report the exact blocker for a new decision. No alternate infrastructure is pre-authorized.

### 2. Publish from the author environment, not from privileged CI

Use a repository-maintained `pnpm pr:visuals` entry point backed by tested modules under `tooling/`. Run the trusted tool, not an unreviewed fork implementation with elevated access. Take an explicit PR or intended base/head and a local manifest, never guessed remotes or a directory upload. Default to preview; authorized publish is explicit. Bind local state to the PR, head and input fingerprints outside Git.

- Inputs: stable group ID, kind (`changed`, `added`, `removed`, `motion`), caption fields, before provenance and local file roles. Validate every file, type, size, expected pairing and public-data clearance before the first upload. Reject duplicate images within a pair, unsafe paths and unapproved media. No raw credentials or personal paths in output.
- After applicable hands-on acceptance, use a draft as staging. Both upstream writers and fork authors upload through one small, replaceable adapter for the upload endpoint that GitHub CLI's `--attach` calls, scoped to the upstream repository for writers and to the verified writable public head fork otherwise, then reference canonical GitHub attachment URLs in the body. Writers do not use `gh pr edit --attach` directly: that command writes the body itself, which would bypass the re-read and region-only replacement below, and it gives no upload result to reconcile on a partial failure. Both paths then share one tested transport, one read-back and one retry state. The cost is that writers also depend on the undocumented endpoint; it is the same endpoint `--attach` uses, so a change there breaks both alike, and the adapter is the single place to switch. Use existing authorized CLI authentication; never export credentials to files or logs. Do not silently retry an access denial with broader rights.
- Render readable headings and adjacent, captioned Before/After cells, single-sided images, or a standalone video. Keep the complete matrix and independent text in the Test plan. Replace only the managed Key visuals region, with minimal machine-readable group IDs, roles and the verified revision. Reject ambiguous boundaries or competing edits; re-read before and after writing. Preserve the rest of the template.
- Reconcile partial success against the actual PR before bounded retries. Reuse valid assets for the same inputs and stop on unknown write results rather than creating duplicate PRs. Never treat a printed PR URL as success. A changed head needs reconfirmation; replace affected groups, allow explicit reuse of unchanged ones. Do not automatically request review.

This avoids a personal upload repository, browser-session dependency or shared write credential. Retire the adapter if supported CLI behavior passes the same fork trial.

### 3. Verify what a public reader gets

Compare canonical URLs in raw Markdown to the intended groups in [GitHub-rendered HTML](https://docs.github.com/en/rest/pulls/pulls). Match attachment identities rather than literal signed URLs. Ignore hidden comments, code samples, unrelated images and broken placeholders. Publish first: an unreferenced upload need not be public. The publisher verifies loading and playback in an independent public reader. The CI assessment checks the rendered group structure and public media availability, not visual similarity or the fidelity of playback.

Keep public probes unauthenticated and separate from GitHub metadata reads. Allow only canonical GitHub attachment IDs and the exact HTTPS media redirect hosts observed and reviewed in the trial. Validate each hop; bound redirects, bytes, dimensions, time and retries. Reject unknown targets, mismatched content and non-media responses. Never expose signed URLs, response bodies or author-supplied markup in logs. Distinguish temporary assessment failures from missing media.

### 4. Make the exception auditable

A technical failure is a blocker, not `n/a`. Report missing groups, attempts, remaining options and the required decision. The author can leave a clearly incomplete draft after prior acceptance. No direct Ready, review request or completion claim while unresolved.

Use a dedicated original PR comment from a different current maintainer (Maintain or Admin), not mutable prose in the PR. Bind approval to PR, full head, visual section fingerprint, named group IDs and a nonempty reason. Supply the exact proposed command in diagnostics; require explicit human action. Ignore bot identities, automated approvals, authors, edits and unverified permissions. Recheck the authoritative comment and permission on each assessment. Deletion, edit, explicit revocation, head movement or visual edits invalidate the grant. Expose a link and covered groups; never suppress unrelated failures. GitHub identity alone cannot distinguish a human from an agent using that same account: prohibit delegated approval in agent rules and retain an audit trail.

### 5. Keep the check independent, advisory and safe for forks

Use a dedicated `PR visual evidence` result, separate from the AI gate. Follow the trusted default-branch pattern of `.github/workflows/promotion-gate.yml`: metadata events only, trusted reviewed code, minimal read access plus check reporting, no fork checkout, PR-supplied code, PR caches, secrets or model calls. Keep logic in testable modules, not shell interpolation. Ignore ordinary comments unless relevant to a grant or its invalidation.

- Recompute on open, reopen, synchronize, edit including retargeting, draft/ready transitions, waiver events and manual reassessment. Resolve the live PR, not a stale event payload. Serialize per PR; identify each report by PR number and head: the check run's `external_id` is `pr:<number>:fp:<fingerprint>`, because check runs belong to a commit that several pull requests can share. Re-read head, base, body and approvals before reporting; discard superseded runs and reconcile changes during publication. Retire outstanding work on close.
- Check complete changed-file metadata including renames alongside the declaration. Exempt only actual same-repository promotion and sync-back pairs. Require a concrete nonvisual reason; flag conflicting UI signals for independent clarification, not blanket rejection of UI-related paths. Incomplete metadata or unavailable GitHub is inconclusive, never clean.
- Report a check run named `PR visual evidence`. Verified, not applicable and waived are `success`; missing/stale, needs clarification and check error are `failure`. The failure title starts with "Not ready for review"; the summary lists missing groups, the owner of the next action (author or maintainer), and whether the cause is content or a check error. It is not an AI verdict or automatic approval. It becomes a required `dev` context after the replay in the migration plan. Bound retries and allow a fresh run after outage, cancellation or a missed event. Extend the existing gate watchdog to this context, so a pull request whose check never reported gets a failure with a recovery action instead of staying pending. A manual transition to Ready cannot be prevented by this check, but merging can.

### 6. Make readiness require visuals, for forks too

Move the label decision into one tested module, run by exactly one workflow, `pr-readiness.yml`, from default-branch code. It runs on pull request state changes and when a reporter (the review gate, the visual check, its watchdog) dispatches it after posting a result; reporters never write the label. Its runs are serialized per pull request without cancellation, and each decides from the live PR and both results it reads, so the last run reflects every change. Several writers with re-read guards were tried first; every review round found another interleaving, so the guards were replaced by one writer. Both inputs are required: the gate's verdict (a passing skip for forks; for a fork, no gate status yet also counts, because a first-time contributor's review run waits for workflow approval while this check does not). A status posted before the last ready or reopen keeps its state: a stale passing skip may count for a fork, a stale failure never counts and a passing visual result for the current head and body fingerprint. A result for an older head or body never changes the label.

The readiness workflow runs on `pull_request_target` and `workflow_dispatch`, so it receives a write token on fork events. It never checks out PR code. It does not run on `edited`: the visual check runs on every edit and dispatches it once the new result is posted. `workflow_dispatch` is one of the events `GITHUB_TOKEN` may start ([GitHub docs](https://docs.github.com/en/actions/concepts/security/github_token)). Every evaluation corrects a stale label it finds, so a failed run heals on the next event.

For forks, the label means "not a draft and visual evidence passed". The AI review did not run. The bridge must say so; the label itself does not carry that fact, and the bridge reads it from the head repository in the payload.

GitHub's **Approve workflows to run** button starts CI for first-time contributors only. It does not start `pull_request_target` workflows, which always run, and it does not start an AI review. The [GitHub documentation](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository) confirms `pull_request_target` runs regardless of approval settings, so the visual check and the readiness label work for first-time contributors without approval.

## Risks / Trade-offs

- Undocumented endpoint or later fork deletion → isolate the adapter, verify read-back and preserve durable textual evidence. Do not promise permanent attachment hosting.
- Misleading screenshots or file heuristics → human review retains judgment. Replay false positives before enforcement.
- Body-only edits and shared commit IDs → PR-specific reports and live rechecks. A commit-only status is insufficient proof of current PR content.
- Gate and visual check finishing in either order → each dispatches the single readiness workflow; its serialized runs decide from the live state, so the last one sees both results.
- Someone adds the old label by hand during migration → the bridge still announces it, bypassing the visual check. Accepted for the short migration window; afterwards the bridge ignores it and the label is visibly deprecated.
- Bridge not yet accepting fork authors → labelled fork PRs stay silent there, as today. Ship the bridge change first so fork labelling is announced.

## Migration Plan

1. Obtain trial permission and pass the fork experiment. Then ship the author command, rules and non-required check. Replay [#934](https://github.com/slax-lab/slax-reader/pull/934), whose images were pasted by hand, as a control that the check asks to republish through `pnpm pr:visuals`, and [#939](https://github.com/slax-lab/slax-reader/pull/939), [#937](https://github.com/slax-lab/slax-reader/pull/937), [#898](https://github.com/slax-lab/slax-reader/pull/898) and [#833](https://github.com/slax-lab/slax-reader/pull/833) as missing-media controls. Do not demand new metadata from historical fixtures when measuring old content.
2. Replay the 20 most recent pull requests into `dev` (fork, same-repository, nonvisual, sync-back). Pass condition: no false failure, and every failure is a real missing or broken visual. The current 20 cover 10 pull requests touching UI files and 2 forks. Fix any false failure and rerun the replay before step 4.
3. Enable the readiness condition only after the advisory check has reported reliably during observation, and after the bridge change `notify-fork-pull-requests` has shipped. Until then the label keeps today's rule.
4. Add `PR visual evidence` to `.github/rulesets.expected.json` for `dev`, then have the administrator apply the live ruleset locally. Merge the check workflow first; a required context with no producer would block every pull request. Do not modify `beta` or `main`.
5. Roll back by disabling the readiness condition, the advisory producer or the fork adapter independently; report blocked delivery instead of silently omitting media. Retain native uploads, existing approval requirements and the existing AI gate.
