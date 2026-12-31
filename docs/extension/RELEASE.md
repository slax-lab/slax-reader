# Extension releases

The [Extension release workflow](../../.github/workflows/extension-release.yml) packages Chrome ZIPs after merged PRs reach `dev`, `beta` or `main`. It uses the same stable source-version increase rule as the CLI. It publishes to [GitHub Releases](https://github.com/slax-lab/slax-reader/releases).

## Eligibility and channels

Both conditions must hold across the complete push's before/after comparison:

1. `apps/extension` changed, including a package-version-only change.
2. `apps/extension/package.json` has a greater stable three-part version than the destination branch previously had.

The workflow also verifies a merged PR targeting that repository and branch with the exact event SHA. Unrelated or unchanged-version merges skip successfully. Invalid source identity, missing history, forced pushes and version decreases fail. A transient PR association lookup is retried before a build can start. Direct pushes without a matching merged PR skip. No version is incremented automatically.

For source version `1.16.3`:

| Destination | Build profile | GitHub tag | Display version | Release state |
| --- | --- | --- | --- | --- |
| `dev` | `preview` | `ext-v1.16.3-dev` | `1.16.3-dev` | Prerelease |
| `beta` | `beta` | `ext-v1.16.3-beta` | `1.16.3-beta` | Prerelease |
| `main` | `production` | `ext-v1.16.3` | `1.16.3` | Stable |

Chrome's `manifest.version` stays `1.16.3`; `version_name` carries the channel display version. WXT omits a redundant stable `version_name`, so Chrome displays `version` on main. Source versions must satisfy Chrome's numeric component bounds (0–65535, with a nonzero version). Existing public manifest keys preserve the preview, beta and production extension IDs. Promotion compares against the destination's previous version, so the same base version can progress through all three channels without additional version edits. Use merge commits for promotion as required by the repository branching rules.

## One-time public configuration

The build selects the destination Environment (`dev`, `beta` or `main`) and reuses its existing **variable** `WEB_BUILD_CONFIG` by default. There is no need to create a separate extension variable when its URLs and session settings match the Web app. Repository-level variables follow GitHub's normal Environment precedence; values are never copied between channels automatically.

| Web field | Extension field |
| --- | --- |
| `PUBLIC_BASE_URL` | `PUBLIC_BASE_URL` |
| `AUTH_BASE_URL` | `AUTH_BASE_URL` |
| `SHARE_BASE_URL` | `SHARE_BASE_URL` |
| `DWEB_API_BASE_URL` | `EXTENSIONS_API_BASE_URL` |
| `COOKIE_DOMAIN` | `COOKIE_DOMAIN` |
| `COOKIE_TOKEN_NAME` | `COOKIE_TOKEN_NAME` |

The Web JSON is validated against its existing public schema, then only those six fields are forwarded. OAuth, Stripe, Turnstile and push configuration are excluded from the extension subprocess.

If extension settings need to differ, add an optional `EXTENSION_BUILD_CONFIG` variable in GitHub **Settings → Environments** for that destination. A nonempty value replaces the entire configuration source; an invalid override fails without falling back to Web values or merging fields. All six fields below are required in an override. These are placeholders, not usable deployment settings:

```json
{
  "PUBLIC_BASE_URL": "https://reader.example.test",
  "AUTH_BASE_URL": "https://reader.example.test",
  "SHARE_BASE_URL": "https://share.example.test",
  "EXTENSIONS_API_BASE_URL": "https://api.example.test",
  "COOKIE_DOMAIN": ".example.test",
  "COOKIE_TOKEN_NAME": "slax_session"
}
```

The optional extension override fields are `GOOGLE_ANALYTICS_MEASUREMENT_ID` and `UNINSTALL_FEEDBACK_URL`. Extension release URLs must use HTTPS and contain no embedded credentials or fragments. Values must be single-line strings. Unknown fields for the selected schema, `SLAX_ENV`, analytics API secrets and publishing credentials are rejected. The branch selects the runtime profile. Match the Web session-cookie configuration and configure its existing extension/bridge allowlist for that profile's extension ID. See [development configuration](development.md#configuration-location) for field ownership.

Missing or invalid configuration stops packaging before a tag or Release is created. Build subprocesses receive only public values and a small system environment allowlist; ignored local configuration files are neither required nor used for CI releases. The release tool refuses to build when selected `deploy/local/.env.extension*` files exist. CI uses frozen dependencies, Node 24.15.0, pinned pnpm, and Python 3's standard library for ZIP inspection.

The workflow token needs `contents: read` and `pull-requests: read` for detection, read-only repository access during build, and `contents: write` plus `pull-requests: read` during GitHub publication. Existing Environment approval policies still apply to the build job. Only the protected `store-check` (read-only) and `store-draft` (upload) jobs need Google access.

## Publishing a version

1. Prepare an extension PR from `origin/dev` with the intended changes and an explicit stable `apps/extension/package.json` version increase. Update the lockfile through pnpm if the package metadata requires it. The initial workflow PR includes a human-requested bump from `1.16.2` to `1.16.3` to exercise the first eligible release after merge.
2. Run ordinary extension validation and `pnpm test:extension-tooling`, then merge through normal review.
3. Inspect the Extension release Actions run. Detection reports eligibility or the skip reason. Eligible builds reuse the destination's public Web configuration (or complete extension override) and generate an isolated WXT package.
4. Download the ZIP and `SHA256SUMS` from the corresponding `ext-v...` Release. Promote through the existing `dev` → `beta` → `main` process for subsequent channels.

Each Release contains `slax-reader-extension-<display-version>-chrome.zip` and `SHA256SUMS`. An attempt-specific Actions artifact also retains `release.json` with repository, immutable source SHA, branch, profile, versions, extension ID and ZIP hash. Publication downloads the successful build by immutable artifact ID, verifies the event/source and actual archive again, then creates the tag at that exact merged SHA. The ZIP inspector checks entries, CRC, manifest identity and referenced resources. There is no npm publication. Extension Releases explicitly preserve the monorepo's existing **Latest** selection, so locate stable extension releases by their `ext-v` tags rather than the global latest-release endpoint.

New stable Releases and the **Extension release** Actions summary include copyable extension changes since the highest lower stable `ext-vX.Y.Z` ancestor. Preview and other product tags do not set the baseline. Notes remain available if upload is disabled or fails. Reruns preserve manual edits to existing GitHub Release descriptions. Preview notes continue to use GitHub's normal generator.

## Optional Chrome Web Store draft upload

The repository Actions variable `CWS_DRAFT_UPLOAD_ENABLED` defaults to off. Set it to `true` only after completing the setup below. On the first attempt of an eligible `main` push, the `store-draft` job runs after GitHub publication. It verifies the tag, original artifact and released bytes, then uploads the same ZIP to the existing [production item](https://chromewebstore.google.com/detail/slax-reader/gdnhaajlomjkhahnmiijphnodkcfikfd) as a **draft**. `dev` and `beta` never request store access. Enabling the job does not backfill prior releases.

### One-time setup

1. In the [Developer Dashboard](https://chrome.google.com/webstore/devconsole/), select the publisher and check the production extension ID `gdnhaajlomjkhahnmiijphnodkcfikfd`. Verify that the published version matches the last stable GitHub extension release, no draft or submission is pending and the item accepts ZIPs. If [Verified CRX Uploads](https://developer.chrome.com/docs/webstore/update#protect-your-package-updates) is enabled, leave the switch off: that item requires signed CRX files.
2. Enable the Chrome Web Store, IAM Service Account Credentials and Security Token Service APIs in Google Cloud. Create a dedicated [service account and link its email to the publisher](https://developer.chrome.com/docs/webstore/service-accounts) in the dashboard. Check for an existing linked account first; a publisher supports only one. Do not create a service account key.
3. Configure [Workload Identity Federation through a service account](https://github.com/google-github-actions/auth#workload-identity-federation-through-a-service-account) for issuer `https://token.actions.githubusercontent.com`. Map `google.subject` to `assertion.sub` and a repository ID attribute to `assertion.repository_id`. Restrict the provider condition to **all** of the trusted repository and owner numeric IDs, `assertion.repository == 'slax-lab/slax-reader'`, `assertion.ref == 'refs/heads/main'`, `assertion.event_name == 'push'`, `assertion.workflow_ref == 'slax-lab/slax-reader/.github/workflows/extension-release.yml@refs/heads/main'` and `assertion.environment == 'chrome-web-store'`. Grant `roles/iam.workloadIdentityUser` on this service account only to that repository's federated principal set. Do not trust the whole pool or organization.
4. In GitHub **Settings → Environments**, create `chrome-web-store`, restrict deployment branches to `main` (no tags), and set these **Environment variables**. Keep them out of build configuration and application bundles.

   | Variable | Value |
   | --- | --- |
   | `CWS_PUBLISHER_ID` | Publisher ID from **Publisher → Settings**, distinct from the extension ID |
   | `CWS_WORKLOAD_IDENTITY_PROVIDER` | `projects/<project-number>/locations/global/workloadIdentityPools/<pool>/providers/<provider>` |
   | `CWS_SERVICE_ACCOUNT` | Linked service account email |

5. Restrict the provider to `assertion.ref_type == 'branch'` and `assertion.run_attempt == '1'` as well. Verify [read-only item status](https://developer.chrome.com/docs/webstore/using-api) before enabling any store writes.

### Check the connection without uploading

Set both switches under **Settings → Secrets and variables → Actions → Variables** at repository level, not in the Environment. Both modes default to off. Change the active flag to `false` before enabling the other one.

| `CWS_CONNECTION_CHECK_ENABLED` | `CWS_DRAFT_UPLOAD_ENABLED` | Store behavior |
| --- | --- | --- |
| `false` or unset | `false` or unset | No store access |
| `true` | explicitly `false` | Read status on the first attempt of each verified merged main push |
| `false` or unset | `true` | Upload a draft only after an eligible stable GitHub Release |
| Any other combination, including both `true` | | No store access |

1. Keep uploads explicitly `false`, turn the check on and wait for the next reviewed merge into `main` containing this workflow. No version bump is necessary. A normal eligible GitHub release still proceeds independently. A PR run, another branch, manual dispatch or a rerun cannot perform this check.
2. In **Extension release → store-check**, confirm the production ID, published version and submitted revision state in the summary. The job uses the same protected environment and federation as the uploader but requests only `chromewebstore.readonly` for five minutes. It calls `GET :fetchStatus` once without downloading a build. A successful read does not establish upload access or rule out a draft; check the Package tab separately.
3. Turn the check off after validation. If it fails, inspect the environment settings, provider condition, service account binding and publisher association before trying another main merge. Do not expand federation or enable writes to diagnose a failed read.
4. Only after separate release approval, enable `CWS_DRAFT_UPLOAD_ENABLED=true`. Only the protected check and draft jobs have `id-token: write` and read-only repository access. The draft job requests `https://www.googleapis.com/auth/chromewebstore`, which also permits submission. Protect the workflow and trust conditions; the scope requested by the check is a workflow restriction, not a separate IAM principal.

### For each release

Keep Actions as the only package uploader while enabled. The [status API](https://developer.chrome.com/docs/webstore/api/reference/rest/v2/publishers.items/fetchStatus) does not reliably identify unsubmitted drafts. Before any manual package upload, disable the switch and check whether a run is still processing.

1. Check the run summary and compare the draft's version on the dashboard **Package** tab with the exact `ext-v` release. After an `IN_PROGRESS` upload response, the first `SUCCEEDED` status ends polling even if the preceding upload also succeeded. The status is item-level, not tied to a specific upload ID. Confirm the draft version in the dashboard before submitting; the published version does not identify the draft.
2. Review the GitHub change notes and copy the relevant text into each applicable [Store listing description](https://developer.chrome.com/docs/webstore/cws-dashboard-listing). The upload API does not accept release notes.
3. When ready, use **Submit for Review** in the dashboard. The workflow never submits or publishes, including staged publication, and does not modify the listing or rollout.

## Installing a ZIP

Verify the checksum before extracting (for example `shasum -a 256 -c SHA256SUMS` in the download directory). Keep the extracted files in a persistent directory. Open `chrome://extensions`, enable **Developer mode**, select **Load unpacked**, and choose the directory containing `manifest.json`. Replace that directory's contents and reload the extension for a manual update. The ZIP is an unpacked extension distribution, not a signed CRX or automatic update feed.

## Retry and recovery

Branch-specific non-canceling concurrency preserves queued event identities. A queued event may release its original SHA after the branch advances, provided that SHA is still in the branch's history.

For a failed **GitHub publication**, use **Re-run failed jobs** while its successful build artifact is retained (30 days). This reuses the original ZIP. Matching tags and asset bytes are accepted; missing assets are uploaded. If an upload response was lost, a retry checks the remote bytes before deciding whether to upload. Authentication/API failures, moved tags, duplicate asset names, incorrect Release state and differing bytes stop publication. Existing assets and tags are never overwritten or deleted by this workflow.

A full rerun rebuilds the revision using current public configuration. If those bytes differ from an already published asset, it fails explicitly; use the retained artifact for recovery. For a required content/configuration correction, submit a new PR with a new version rather than reusing or moving a published tag. Disable/revert the workflow to stop future releases; leave published tags and assets intact. An application rollback should be delivered as a reviewed revert with a greater extension version.

### Store recovery

Reruns never request Google access or repeat a store upload, even if the first attempt stopped before authentication. The GitHub Release and notes survive a failed store job. Check the dashboard before deciding what to do next:

- **Missing settings or authentication failure:** Correct the protected variables, provider condition or service account binding. For this release, use the manual recovery procedure below.
- **Previous release outstanding or intentionally skipped:** If the previous stable GitHub version is newer than the live store version, the job stops to protect a possible draft. Resolve pending uploads, reviews or staged versions manually. For a skipped version, reconcile the latest desired ZIP directly; do not publish an obsolete version to unblock the workflow.
- **Timeout or lost response:** Treat the outcome as unknown. Wait for processing to settle, then check the dashboard. If the correct draft exists, continue manual review. If a matching or newer version has already been submitted or published, do not upload again. Never replace an unidentified draft.
- **Manual recovery or shutdown:** Set `CWS_DRAFT_UPLOAD_ENABLED=false` and account for any running job. If the desired package is confirmed absent and there is no conflicting state, verify the latest intended stable ZIP against `SHA256SUMS` and upload it manually. Complete normal dashboard review and submission, then re-enable only once versions align and no draft remains. To retire access, also revoke the federation binding. Keep the GitHub tags and assets intact.
