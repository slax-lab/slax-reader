# Design

## Context

The [extension workflow](../../../.github/workflows/extension-release.yml) already verifies a merged PR and version increase, builds once and publishes a validated Actions artifact to GitHub. [The release tool](../../../tooling/extension-release.mjs) records the SHA, profile, item ID and ZIP digest but asks GitHub to generate repository-wide notes. The [workflow tests](../../../tooling/extension-release-workflow.test.mjs) currently forbid store integration anywhere in that workflow.

Chrome separates [uploading a package](https://developer.chrome.com/docs/webstore/using-api#uploadexisting) from [submitting it](https://developer.chrome.com/docs/webstore/api/reference/rest/v2/publishers.items/publish). Even `STAGED_PUBLISH` submits for review. Neither operation accepts release notes. The [listing description](https://developer.chrome.com/docs/webstore/cws-dashboard-listing) can contain an update log edited by a maintainer.

## Goals / Non-Goals

**Goals:** Keep one verifiable production package, one copyable change summary and one manual decision about submission. Make store failures recoverable without rebuilding or changing GitHub outputs.

**Non-Goals:** No signing service, extension runtime changes, listing editor, browser automation, automatic version bumps, new store item, submission or publication. No additional release trigger or backfill of historical releases.

## Decisions

### 1. Continue the existing workflow after GitHub publication

Add a `store-draft` job depending on successful `build` and `publish` in the same branch queue. Require the canonical repository, a `push` to `refs/heads/main` and an explicit repository switch `CWS_DRAFT_UPLOAD_ENABLED=true`. Default to off. This preserves the original event and immutable artifact ID without relying on another workflow firing from a token-created Release.

Check out the event SHA without persisted credentials. Reuse the existing source, production manifest, archive and hash checks against the build artifact. Re-read the exact `ext-v<version>` tag and non-draft, non-prerelease GitHub Release, require one matching ZIP and checksum, and compare the asset bytes with the build. Never use global Latest, rebuild, or upload the enclosing Actions archive. Refuse a superseded version by comparing the current `main` extension version, not by requiring its tip SHA to be unchanged. Unrelated later merges are harmless.

### 2. Prepare one stable-only summary

Use the [CLI release notes](../../../tooling/cli-release.mjs) as a precedent for numeric ancestor selection and source binding; do not call its CLI-specific renderer. Before creating a new stable Release, select the highest strictly lower reachable `ext-vX.Y.Z` tag. With complete history but no predecessor, label the first stable release. Fail on incomplete history or comparison errors instead of falling back to all repository PRs.

Use the net diff under `apps/extension/` and the corresponding non-merge commits. Group concise, deduplicated extension subjects into additions, fixes and other changes. Strip conventional prefixes and escape untrusted text for Markdown and Actions. For mixed changes or merge-only edits, use neutral descriptions of the affected extension areas rather than a cross-product title. Do not turn test-only edits or a version-only bump into user-facing fixes. No external summarizer or raw PR bodies are needed.

Keep the version and plain-text bullets easy to copy, with comparison/source links outside the block. Bind the rendered notes and baseline to the source and digest in the internal build artifact, outside the ZIP. Verify on publication, set an explicit stable Release body instead of `generate_release_notes: true`, and write the same notes to the publication summary before any store job. Keep preview notes unchanged. Never patch an existing body on retry.

### 3. Limit authorization and store operations

Use a protected production-only GitHub Environment restricted to `main`. Give only the store job `id-token: write` with read-only repository access. Use GitHub OIDC and Google Workload Identity Federation to obtain a short-lived token for a [publisher-linked service account](https://developer.chrome.com/docs/webstore/service-accounts). Constrain the trust policy to this repository, workflow, environment and branch. Pin the Google authentication action by reviewed commit, request the `chromewebstore` scope only after local checks, and avoid creating a credential file. Keep publisher ID, provider and service account identity in environment variables. Fail on missing settings when enabled.

The scope also permits publishing. Restrict the client to two operations on the fixed production item: `GET ...:fetchStatus` and `POST ...:upload` on the v2 media upload path. Send only the ZIP. Reject redirects and unexpected item identities. Do not install project dependencies in this job. Report only sanitized status, version, tag, digest, dashboard link and next action; never log tokens, raw payloads or authorization headers. Retain the existing prohibition on store credentials in every earlier job.

### 4. Protect outstanding drafts and uncertain writes

[Status](https://developer.chrome.com/docs/webstore/api/reference/rest/v2/publishers.items/fetchStatus) identifies published and submitted revisions and recent asynchronous processing, but does not expose a reliable unsubmitted draft version or digest. Treat the workflow as the sole package uploader while enabled. Before enabling it, check the dashboard for outstanding drafts. Pause it before any manual package upload. Maintainers can still edit listing text and submit the draft manually.

- Before sending bytes, check the expected item, current published version and submission state. Stop for active processing, pending review, staged submissions, unresolvable status, or an equal/newer store version. Do not cancel anything. If the previous stable GitHub version exceeds the published version, assume an earlier draft may still need attention. Require manual reconciliation, even if that version was intentionally skipped.
- Send at most one upload on the first workflow attempt. On immediate success, verify the returned item and version. For `IN_PROGRESS`, poll status with bounded backoff for up to five minutes. Accept only a completion observed after that upload for the same item. Label asynchronous success as processing complete and ask the maintainer to verify the draft version; the published version is not evidence of a draft.
- On a rejected request, unexpected response, missing status, or timeout, fail the store job with a specific next action. A lost response is an unknown outcome. Never automatically replay the POST. On workflow reruns, preserve GitHub recovery but skip the store write with a manual recovery notice, even when the earlier attempt may have stopped before upload. This conservative rule avoids relying on expiring artifacts as a durable draft ledger.

### 5. Check connectivity without enabling uploads

Use the same protected environment, workflow, push event and first attempt required by the existing provider. Only the two protected store jobs may request OIDC. A separate check job follows successful detection, independent of build and publish. Require `CWS_CONNECTION_CHECK_ENABLED=true` and `CWS_DRAFT_UPLOAD_ENABLED=false`. Verify the merged PR even when the version is unchanged. Keep both store jobs inactive on conflicting settings; an absent check flag preserves the normal release path. Request `chromewebstore.readonly` only, call `GET :fetchStatus` once, and never download a build or run upload code in this job. Do not add manual dispatch or broaden federation. A successful check cannot establish write permission or absence of a draft.

## Risks / Trade-offs

- **Out-of-band dashboard edits** → The API cannot prove the absence of a draft. The single-uploader convention and previous-version check reduce risk but cannot exclude an uncoordinated manual upload. A suspected conflict requires dashboard inspection.
- **Skipped or failed prior versions** → To resume, verify the current draft, then manually upload the latest verified Release ZIP if needed and complete its normal review cycle. Automatic uploads resume when GitHub and the store are aligned. Never promote an obsolete package just to clear the check.
- **Commit wording varies** → Generated bullets are a starting point. Review them before copying them into localized store descriptions. Store text is never overwritten automatically.

## Migration Plan

1. Ship notes and the disabled store job through the existing branch process. Verify GitHub release identity and unchanged preview behavior without production credentials.
2. The operator checks that the existing item accepts ZIPs, has no unresolved draft and matches the last stable release. [Verified CRX Uploads](https://developer.chrome.com/docs/webstore/update#protect-your-package-updates) require a signed CRX; keep automation off if enabled. Link the service account, configure federation and check status with read-only access before flipping the switch.
3. On the next authorized version increase, compare the dashboard draft version with the GitHub tag and verify no submission occurred. Review and copy the notes, then submit manually when ready.
4. To pause, disable the switch and check any running upload before manual recovery. Revoke the trust binding if needed. Keep GitHub Releases, tags and any existing store draft intact.
