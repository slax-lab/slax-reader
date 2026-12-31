# Continuous Integration (CI)

## Scope and change policy

- **Owns:** CI scope selection, workflow and gate mechanics, workflow evolution and lifecycle,
  the promotion-integrity check, ruleset drift detection, the required configuration check,
  review readiness, daily full validation, Mobile EAS builds, release verification, and local
  verification commands.
- **Does not own:** branch protection, approvals, promotion, sync-back, or hotfix policy
  (`docs/BRANCHING.md`); review policy (`REVIEW.md`); the verification-evidence procedure
  (`docs/DEFINITION-OF-DONE.md`); the normative CI and branch requirements
  (`openspec/specs/ci-scope-selection/spec.md`, `openspec/specs/release-branching/spec.md`).
- **Intake:** CI mechanics, workflow behavior, and troubleshooting. A new required context or
  merge-method restriction enters the codified ruleset and its owning spec first.
- **Outflow:** branch policy moves to `docs/BRANCHING.md`; verification policy moves to
  `docs/DEFINITION-OF-DONE.md`. Update inbound links and keep old links working.

Application validation runs on pull requests, including promotion PRs, and through independent daily full validation on dev. Each PR CI workflow first checks the complete PR merge-base/head diff with `tooling/ci-scope.mjs`. Detection checks out full history and needs no pnpm installation. Unrelated workflows can therefore appear with a small detection job, while their build and test jobs are skipped. Application suites do not run again solely because the PR merged into dev, beta, or main; the separate Mobile EAS release gate is the only exception and runs only after a committed Mobile build-number increase.

The detector uses the PR's actual base branch and includes earlier PR commits, removed files, and both sides of a rename. It does not depend on GitHub's limited path-filter file window. Missing revisions, shallow history, and failed comparisons fail visibly rather than return an empty selection. The job summary lists selected and skipped scopes; detector output records the input paths that selected each scope.

Branch responsibilities, the protection table, approvals, promotion, sync-back, and hotfix steps live in `docs/BRANCHING.md`. This page owns how CI selects and enforces its checks.

## Gate job contract

Each application CI workflow ends in a terminal gate job whose name is a ruleset-referenced contract: `Web CI gate` and `Extension CI gate` in `frontend-ci.yml`, `API CI gate` in `api-ci.yml`, `Mobile CI gate` in `mobile-ci.yml`, `CLI CI gate` in `cli-ci.yml`, and `Tooling CI gate` in `tooling-ci.yml`. The gate fails when any job in its suite failed and succeeds otherwise, so a suite that `ci-scope` skipped reports success and never blocks. `tooling/ci-workflow.test.mjs` asserts the exact gate names and their `if: always()` wiring; renaming one without updating the rulesets strands its required context at "Expected" and blocks the branch.

Node.js runtime coverage is part of that contract: `cli-ci.yml` runs the CLI typecheck, tests, and package smoke on Node 22.22.2, 24.15.0, and the pinned Node 26 release (26.12.1), and the `tooling-ci.yml` `check` job runs `pnpm test:preflight` and `pnpm test:ci` on Node 22.22.2 and 26.12.1; the CLI and Extension release-tooling suites keep Node 24.15.0 in their own jobs. Both matrices disable `fail-fast`, so a failure on one Node line does not cancel the others. Every version is an exact patch pin, and changing the declared `engines` support range requires the matching matrix change.

## Promotion integrity check

On `main` the six suite gates are required through `promotion integrity` rather than as separate ruleset contexts; the promotion pull request still reports them because every pull request runs the application CI workflows.

`.github/workflows/promotion-gate.yml` runs on `pull_request_target` for pull requests targeting `beta` and `main`. The workflow file and the gate script both come from the default branch — pinning the script to the pull request's base commit was rejected because the script does not exist on `beta`/`main` until the first promotion lands, which would leave the required context silently missing exactly when the gate first matters — so the only code that runs comes from a reviewed, protected branch (for a `dev` → `beta` promotion the head *is* the default branch; the trust boundary there is `dev`'s review process itself). The required `promotion integrity` context is a check run the script explicitly creates on the head SHA through the Checks API — not the conclusion of the workflow job itself (the job is named `Promotion gate runner` so it cannot collide with the required context). Every failure path still reports a failing check run; only an unreportable verdict fails the job, which leaves the context missing and blocks the merge. One residual is inherent to the required-context model: GitHub matches required checks by name, so any workflow that lands on a protected branch with `checks: write` runs as the same GitHub Actions app and could mint a same-named success on a head SHA. Landing such a workflow requires passing `dev` review in the first place, the gate re-asserts on every `synchronize`, and the administrator's merge remains the designed backstop. The check fails closed on any API shape it does not recognize and asserts:

- The head branch is an allowed source and lives in this repository: `dev` or `hotfix/*` for `beta`; `beta` or `hotfix/*` for `main`. A fork branch named `dev` is rejected.
- The six application CI gates, reported by the GitHub Actions app, are present and completed successfully on the pull request's head commit. A skipped suite gate counts as success only because `ci-scope` did not select that suite for the diff.
- For a `beta` → `main` promotion, the beta-environment deployment evidence is green. Deploy workflows attach their conclusions to the merged pull request's head SHA rather than the merge commit, so the gate resolves the promotion head through the merged pull request that produced the `beta` tip, then reads the `beta` deployments on that head SHA and the `api-deploy`/`web-deploy` run conclusions behind them. Both deploy workflows are paths-filtered, so evidence is required only from a workflow that registered a run for that head SHA — a batch that triggered no deploy workflow has nothing to deploy and passes without it. A `hotfix/*` head skips this evidence, because it never entered `beta`.

The suite gates and beta deploys trigger around the same time as the gate, so the script polls the evidence every 30 seconds up to a 45-minute deadline (`PROMOTION_GATE_TIMEOUT_MS`); a completed failure fails immediately, and a timeout names the contexts still outstanding.

The workflow uses the repository `GITHUB_TOKEN` with `actions: read`, `checks: write`, `contents: read`, `deployments: read`, and `pull-requests: read` (the beta → main provenance lookup reads `commits/{sha}/pulls`); it does not need the administration permission that drift detection uses.

## Ruleset state and drift detection

The expected ruleset state is codified in `.github/rulesets.expected.json`, and `tooling/rulesets.mjs` compares it with the live repository:

- `export` fetches the live rulesets, strips server-assigned identifiers and timestamps, normalizes key order, and writes the committed JSON.
- `check` diffs the live rulesets against the committed JSON, prints per-rule differences, and exits non-zero on drift.
- `apply` pushes the codified state to the GitHub API. Only a human administrator runs it locally with their own `gh` authentication; CI never applies rulesets, because mutation credentials in CI would turn any workflow compromise into a protection-removal primitive.

`.github/workflows/ruleset-drift.yml` runs `check` daily off-peak and on `workflow_dispatch`, authenticating with the `RULESETS_READ_TOKEN` secret — a fine-grained PAT with repository Administration read, which `GITHUB_TOKEN` cannot be granted. It opens or updates one tracking issue when the live state drifts from the codified state or when the token is missing or expired, so silent non-detection is bounded. The comparison is deliberately not a required check: drift pages a human decision and never blocks a pull request. An intentional protection change updates the codified JSON and applies the live rulesets as part of the same change; the next scheduled run then reports no drift.

## Check ownership

| Inputs | Validation |
| --- | --- |
| Web implementation/config/tests | Web typecheck and tests, shared type prerequisites, icon checks |
| Extension implementation/config/tests | Extension compile and tests, shared type prerequisites, controlled release-tooling checks |
| API implementation/config/tests | Generation, lint, typecheck, tests, offline Worker build |
| Mobile implementation/config/tests | Mobile checks and JavaScript bundle |
| CLI implementation/config/tests | CLI typecheck, tests, and package smoke on Node 22.22.2, 24.15.0, and 26.12.1; CLI tooling checks |
| `packages/contracts/**` | All five application consumers |
| Shared frontend packages | Web and Extension |
| Unclassified shared workspace packages | Conservative coverage of all application consumers |
| App root dispatcher | That app and relevant root tooling tests |
| `tooling/run-app.mjs`, `tooling/env-files.*` | Web, Extension, root tooling tests |
| `tooling/pnpm-command.mjs` | All dispatcher consumers and tooling checks |
| CLI release tooling or workflow | Controlled CLI release tests, without Web/Extension application suites |
| Extension release tooling, ZIP inspector, or workflow | Controlled Extension release tests, without Web/Extension application suites |
| `apps/web/env.schema.ts` | Web and root tooling checks, plus Extension release tests that consume the shared schema |
| Workflow sources | Root tooling and workflow contract tests, plus their directly affected suites |
| API deployment template/local infrastructure | API and root configuration tooling checks |
| Mobile deployment inputs | Mobile; no API suite solely due to the `deploy` directory |
| Ordinary Mobile guides/deployment README | No application compilation or bundling solely for prose |
| Design references | Design provenance and icon provenance checks |
| Icon validation tools | Icon validation and their tooling tests |
| Root manifest, shared lockfile, workspace configuration, `.npmrc` | Conservative full validation |
| CI detector, detector tests, composite detection action | All scopes, to verify selection-policy changes |

Documentation is not excluded merely by extension. Web Markdown content can be runtime input, and Mobile fixture Markdown can be runtime input. Unknown application inputs remain conservative. The exact policy and its regression matrix live in `tooling/ci-scope.mjs` and `tooling/ci-scope.test.mjs`.

Root dependency files intentionally retain broad coverage. This implementation does not infer individual dependency graphs from lockfile edits, select individual unit tests, or reuse validation across different PR heads.

## Required configuration check

`agent-config drift check` remains present on every PR and is a required context on `dev`. Its detector runs inside that job so a detection error fails the required context directly. It installs dependencies only if rulesync, OpenSpec, or gh-aw validation is selected:

- Rulesync sources, generated agent paths, and toolchain inputs select rulesync checks.
- OpenSpec artifacts/configuration and toolchain inputs select strict OpenSpec validation.
- Agentic workflow Markdown/imports, compiled locks, actions lock/configuration, pinned setup, and drift tooling select the full pinned gh-aw compilation with strict validation and orphan purging.

Do not add a workflow-level `paths` filter to this required check. A workflow skipped by such a filter can leave a required context pending. Internal conditional steps complete the job normally when no configuration checks apply. A selected validation failure still fails the job.

AI review, its pause control, `PR review gate`, and the watchdog retain their separate policies. CI cancellation is scoped to the same workflow and PR; newer heads cancel obsolete read-only validation without canceling releases or deployments.

Frontend, API, Mobile, CLI, Tooling, and Config CI use the caller workflow name, a distinct suite identity, and the PR number (or run ID outside PRs) as their concurrency key with `cancel-in-progress: true`. A new push cancels older running or pending validation for that same PR and workflow; other PRs and workflows remain independent. The suite identity prevents reusable workflows sharing the Full CI caller from canceling one another. CLI and Extension publication retain their non-canceling branch queues. Already-started runs created before this configuration existed are not retroactively placed in its concurrency groups.

## Workflow evolution and lifecycle

A new workflow needs a distinct trigger, trust boundary, or lifecycle; YAML length alone is not a reason to create one. Put complex state decisions and multi-call API logic in tested modules under `tooling/`, leaving YAML to orchestrate triggers, permissions, concurrency, inputs, and invocation. Workflow names, run names, required contexts, labels, and cross-repository markers are protocols: change their producers and consumers together. Every state has an owner, an invalidation path, and a recovery path. Every required check defines terminal behavior for skipped and cancelled runs and for a producer that never starts. Event-driven checks may be absent while a pull request has merge conflicts because GitHub may not create the review merge ref; the conflicts already block merging, and resolving them must produce a new head with fresh checks.

Workflow files use kebab-case. Display names use a clear domain and, where applicable, an action or suite identity, such as `Config CI`, `API deploy`, or `PR review readiness reset`. A name describes the observable responsibility rather than only the underlying tool. Existing required contexts, producer run names, and cross-repository labels remain explicit exceptions until their consumers are migrated in the same change.

Lifecycle follows the workflow's responsibility:

| Type | Retention and retirement |
| --- | --- |
| Core validation | Evolve the existing suite rather than creating a parallel one. |
| Release and deployment | Retire the workflow with its application or publication channel. |
| Repository governance | Retain an actionable owner for every signal while the protection mechanism exists. |
| Agentic automation | Prefer deleting a companion when the platform removes the trigger or capability limitation that required it. |
| Temporary diagnostic or compensating automation | Record the reason and retirement condition in the workflow when it is created; remove or disable it when that condition is met. |

Permanent core workflows need no artificial expiry date. Dependency upgrades include a review of compensating workflows that depend on the upgraded tool's limitations. In particular, `pr-review-bookkeeping-cleanup.yml` exists because gh-aw cannot currently suppress all of its bookkeeping issues; remove it when a supported gh-aw configuration makes that cleanup unnecessary. Temporary workflows on topic branches are cleaned up when their task finishes. GitHub-owned dynamic workflows are outside this repository's file lifecycle.

## PR visual evidence check

`pr-visual-evidence.yml` reports a check run named `PR visual evidence` on every task pull request, forks included. Logic and tests live in `tooling/pr-visual-evidence.mjs`. The rules it enforces are in `docs/DEFINITION-OF-DONE.md`; this section covers operation.

- **Triggers:** `pull_request_target` (opened, reopened, synchronize, edited, ready_for_review, converted_to_draft), `issue_comment` for `/visuals` commands, and `workflow_dispatch` with `pr=<n>`.
- **Trust model:** the workflow file and the script come from the default branch. It never checks out or runs pull request code, uses no secrets and calls no model. It reads the live pull request through the API and posts nothing if the head or the Key visuals section changes during the run.
- **Scope:** every shipped file under `apps/web`, `apps/extension` and `apps/mobile` needs key visuals or an n/a reason; tests, fixtures, stories, developer documents and tool configuration do not. An n/a reason is questioned when user interface files (Vue, React, styles, images, HTML, Swift, Kotlin, Android resources, locales, rendered Markdown pages) change.
- **Identity:** each check run's `external_id` is `pr:<number>:fp:<fingerprint>`. Check runs belong to a commit, and a hotfix branch can head two pull requests, so readiness and the watchdog use only the runs of their own pull request.
- **Results:** success for verified delivery, a justified n/a, no app file changed, exempt promotion or sync-back pull requests, and valid waivers. Failure titled "Not ready for review" for missing, stale or unloadable visuals, images pasted by hand instead of published with `pnpm pr:visuals`, or an n/a claim that conflicts with the diff. Failure titled "Check error" when the assessment itself could not finish; it never reports success.
- **Waivers:** a maintainer other than the author, with maintain or admin access, posts the exact `/visuals waive` command from the failure summary. It covers the current head and Key visuals fingerprint only. `/visuals revoke` cancels earlier waivers. Edited waiver comments do not count.
- **Missing result:** the `visual-evidence` job in `pr-review-gate-watchdog.yml` posts a failure on open, non-draft pull requests whose head has had no result for 45 minutes. Recovery: Actions → PR visual evidence → Run workflow with `pr=<n>`, or push or edit the body.
- **Required status:** not required yet. After the replay in task 6.4 passes, `PR visual evidence` joins the `dev` required contexts in `.github/rulesets.expected.json`, applied by an administrator.

## Review readiness label

The readiness label tells `slax-notify-bridge` that a human review can start now. It is a **fact**, not a gate: required status checks remain the merge requirement, and the label changes nothing about merging. `tooling/pr-readiness.mjs` owns the decision and `pr-readiness.yml` is its only writer. The review gate, the `PR visual evidence` check and its watchdog post their result, then dispatch `pr-readiness.yml` with `pr=<n>`. Its runs are serialized per pull request, so the last run reads the state after every earlier change.

The repository variable `READINESS_RULE` selects the rule:

| `READINESS_RULE` | Label | Condition |
| --- | --- | --- |
| unset or `legacy` (today) | `ready-for-human-review` | open, not a draft, head in this repository, `PR review gate` passing on the current head |
| `visual` | `review-ready` | open, not a draft, `PR review gate` passing on the current head (for a fork, its passing skip or no gate status yet counts; a failing or pending gate blocks, also when it was posted before a reopen), and the latest `PR visual evidence` check run passing for the current head and body fingerprint |

- Each rule removes the other rule's label, so switching the variable never leaves a stale label.
- Under `visual`, forks can carry `review-ready`. Their AI review did not run by policy; the bridge reads the head repository from the webhook and says so on the card.
- Forks are never reviewed automatically, so external pushes cannot spend inference budget. A maintainer with write access can comment `/review` to run one review of the current head; a later push needs a new request. GitHub's **Approve workflows to run** button starts CI for first-time contributors only and never starts an AI review.
- The gate passes on a skipped or declined review (paused reviews, budget stops, forks). An on-demand run declined without reaching activation is only reported when the gate confirms its trigger was an accepted `/review` request: an unconfirmed run reports no status, so it neither adds nor removes the label.
- The on-demand workflow's run name carries the triggering comment id; `pr-review-gate.yml` parses that id to confirm a declined run, because a `workflow_run` payload does not carry the comment. The name format is a cross-workflow contract.
- A result about a superseded commit never dispatches an evaluation. Any change after an evaluation's reads queues another evaluation behind it.
- `pr-readiness.yml` runs on `pull_request_target` (opened, synchronize, reopened, ready_for_review, converted_to_draft, closed) and `workflow_dispatch` from the default branch, so it has a write token on fork events too. It never checks out pull request code. It does not run on body edits; the visual check dispatches it after each edit's result. Its failures never fail a check; the next evaluation corrects a stale label.
- Only `pr-readiness.yml` writes readiness labels; a test checks that the gate, the visual check and the watchdog grant no label permission. A label on a pull request is written through the issues API, but only `pull-requests: write` authorises it. The reporters carry `actions: write` to dispatch it.

### Turning on the visual rule

The label names are a cross-repository contract with `slax-notify-bridge`. Order:

1. Deploy the bridge change `notify-fork-pull-requests` (done: slax-lab/slax-notify-bridge#99). It reads `readyLabel: review-ready` and `legacyReadyLabels: [ready-for-human-review]`, announces either label once per pull request, and accepts fork authors; without it, fork pull requests would carry the label with no announcement.
2. Confirm `PR visual evidence` reports on new pull requests, then set `READINESS_RULE=visual`.
3. When no open pull request carries `ready-for-human-review`, clear `legacyReadyLabels` in the bridge.
4. Deprecate the old label: description `Deprecated: no longer used. Use review-ready.`, gray, renamed to `deprecated-ready-for-human-review`. Do not delete it; deleting removes it from closed pull requests.

Rollback: unset `READINESS_RULE`. The legacy rule removes `review-ready` on the next evaluation.

## Daily full validation

`full-ci.yml` runs every day at 04:23 Asia/Shanghai (20:23 UTC the previous day), after this workflow is merged into dev. GitHub schedules run from the default branch, currently dev, and may be delayed under load. The workflow requires dev explicitly; keep that default-branch assumption in mind if repository settings change.

The Full CI workflow also supports Actions **Run workflow**, selecting **dev**, or `gh workflow run full-ci.yml --ref dev`. A manual run targeting another ref fails its source guard with an explicit error.

Full CI calls the six existing validation workflows with `full_validation: true`. It skips scope detection entirely and runs Web, Extension, API, Mobile, all three CLI Node versions, all root tooling suites, design/icon validation, rulesync, strict OpenSpec validation, and full pinned gh-aw compilation with orphan detection. Standalone icon jobs are unnecessary because full Web and Mobile validation already includes them. A stale path rule cannot suppress these checks, even if every scope output would be false.

Results and failures are visible in Actions. Daily and manual full runs serialize by ref without canceling an executing run; their child suites remain independent of each other and of PR validation. This workflow has read-only repository permissions and does not call deployment, publication, or AI review. Native Mobile builds remain outside the existing CI suite; the separate EAS cloud trigger below submits a build to EAS without running native build steps on a GitHub runner. No extra notification channel is configured.

## Mobile EAS cloud builds

`mobile-eas-build.yml` runs only for pushes to `dev`. `tooling/mobile-eas-release.mjs` compares `apps/mobile/package.json` with the pushed-before commit and requires a higher `buildNumber`, a consistent `version` and `previousBuildNumber`, `appVersionSource: local`, the `production` EAS environment, the `SlaxShare` app extensions declaration, the Android platform, and `.easignore` rules that keep `apps/mobile/tests` and `apps/mobile/fixtures` in the archive. When the preflight passes, the workflow calls the Mobile CI reusable suite; only after that succeeds does it trigger `eas build --platform all --profile production --non-interactive --no-wait --auto-submit` with the repository `EXPO_TOKEN` secret. The trigger exits after the builds are queued; EAS performs both builds, reads its environment/file secrets and credentials, and submits each finished build with the `production` submit profile in `apps/mobile/eas.json` (iOS to TestFlight, Android to the Play internal track). The workflow-level concurrency key includes the commit SHA, so rapid successive pushes do not replace a pending bump; the EAS job key uses version/build to serialize the same release. The iOS build requires the iOS Firebase file secret and share-extension credentials; the Android build requires the Android Firebase file secret and Android signing credentials. Submission needs the App Store Connect API key and the Google Play service account key in EAS credentials; App Store review and Play promotion beyond the internal track remain manual. Re-running the workflow for the same version queues another pair of EAS builds and submissions, which the stores reject as duplicate build numbers. The behavior is specified by `mobile-eas-cloud-delivery`. The trigger passes no `--what-to-test`: EAS sends it as a submission changelog, which EAS rejects outside the Enterprise plan, and a rejected iOS submission fails the job and leaves the build out of TestFlight. `release-notes.yml` runs on pushes to `main`: its `site` job generates the slax-home changelog entry and opens or updates the slax-home pull request only when the `SLAX_HOME_TOKEN` secret exists; its `app-store` job prepares the App Store version for a new Mobile build through EAS Metadata, attaches the build with the App Store Connect key stored in EAS, creates a Google Play draft production release with release notes using the service account stored in EAS, and never submits either for review. Rules and configuration are owned by `docs/release/RELEASE-NOTES.md`.

## Release verification

API/Web deployment and CLI release workflows keep their own release-specific builds, immutable-source guards, artifact verification, credentials, and serialization. Removing repeated application CI does not remove those checks. CLI release detection still evaluates every protected-branch push and skips unrelated merges or unchanged CLI versions.

See [CLI releases](cli/RELEASE.md) for CLI-scoped descriptions and the distinction between its installable package and GitHub's repository source downloads.

## Local verification

Run from the repository root:

```bash
pnpm test:ci
pnpm test:preflight
pnpm test:cli-tooling
pnpm test:extension-tooling
pnpm exec openspec validate --all --strict
```

The workflow tests check actual conditions and required-status wiring. Controlled release tests exercise publication outcomes without creating public tags, GitHub Releases, or npm versions. Native Mobile job removal is owned by the previously merged Mobile work; this change preserves its check-and-JavaScript-bundle configuration.
