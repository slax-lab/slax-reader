# Extension store draft verification

Change: `upload-extension-store-draft` · `ci/upload-extension-store-draft` · updated 2026-12-31 on `origin/dev` at `20bd7290`.

## Read-only mode and refreshed release exercise (2026-12-31)

The requester selected the protected main check instead of broadening Google trust or granting personal impersonation rights. Keep uploads off and the extension at 1.17.14. This is a tooling change, not a new extension build for distribution.

- **Connection check — partial.** Ran the actual `detect` command against an isolated Git ref with an unchanged extension version and synthetic GitHub PR lookup. A mismatched merge SHA emitted only `eligible=false`. Matching the main push emitted `check_store=true` and `eligible=false`. Ran the `check` command without an artifact directory before building: the process-local network substitute observed exactly one GET to the production item's `:fetchStatus` route and no POST. A second synthetic response showed `1.17.14` and `PENDING_REVIEW` in the summary without the injected private field or token. These are fixture values, not live review status.
- **Current build and recovery — verified locally.** Repeated the WXT production-profile exercise below using the actual 1.17.12 → 1.17.14 tagged history, current tooling, synthetic configuration and simulated APIs. Independently compared the 1,685,369-byte ZIP, GitHub asset and received draft (SHA-256 `d34e1aa67cffab9500b9871d19e9fb8ab11d16c2114770ff55c7ac20957f2eff`). Verified summary/Release agreement, previous-version blocking, lost response and no replay on attempt two.
- **Hosted check — not yet verified.** The repository environment and identity binding were checked, but this branch cannot obtain a protected first-attempt main push identity. Local impersonation was denied before a store request. The requester chose not to change trust conditions. After reviewed promotion, set the check to true with uploads explicitly false, inspect the next merged main run and compare the reported version and submission with the dashboard. Disable the check afterward. A read cannot establish upload rights or exclude a draft.
- **Hosted notes and actual draft — not yet verified.** The requester explicitly kept uploads off. No production release or upload was authorized for this validation. Local runs used substitute endpoints. Inspect the next approved stable Release and, only after separate activation, confirm the draft, unchanged published version and no submission in the dashboard. No application UI or package changes require hands-on UI acceptance.
- **Final checks:** `pnpm test:extension-tooling` 39/39, `pnpm test:ci` 112/112, `pnpm exec openspec validate --all --strict` 232/232. Bugs: verified disjoint switch combinations, retries and no-bump provenance. Security: only the two protected jobs request OIDC; the check requests a read-only token and validates output without forwarding responses. Compliance: reviewed the four updated artifacts and recorded hosted gaps above. No unresolved Important findings.

## Original draft exercise (2026-12-21, base `550e73c2`)

## Outcome and scope

- **Production Release to Chrome draft — partial.** The requester selected draft upload only. The local release commands produced a real production-profile ZIP and delivered identical bytes to local substitutes for GitHub and the Chrome Web Store. The real Actions environment, Google federation, live store state and actual dashboard draft remain unverified; no production access or write was used. The switch defaults to off.
- **Version-specific notes — verified locally, partial on hosted services.** The stable Release payload, publication summary and internal notes file contained the same text. An independent read of the simulated Release confirmed that the ZIP and checksum were the only two uploaded assets. The description is for a maintainer to review and copy. The store API cannot update listing text. Live GitHub rendering and manual store entry were not exercised.
- **Manual submission — verified at the client boundary.** All intercepted store calls were status reads or binary uploads, with no submission, publication, cancellation or listing operation. The test does not establish a change in the real store.

## Running exercise

Used Node 24.15.0, pnpm 11.25.0, Python 3 and WXT on macOS. An isolated Git directory used the actual `ext-v1.17.9` (`40faf292`) and `ext-v1.17.11` (`7a80c2d3`) history with a synthetic main push, merged-PR response, public example URLs and test identifiers. The extension and selection sources matched the tagged tree. The tool changes came from the task worktree. A process-local fetch substitute recorded requests and retained the simulated tag, Release, assets and draft bytes. No real release refs were moved. Google auth and GitHub runners were not involved.

1. Ran `node tooling/extension-release.mjs` with `detect`, `preflight`, `prepare`, `verify` and `publish` in order. The production item was `gdnhaajlomjkhahnmiijphnodkcfikfd`; the selected baseline was `ext-v1.17.9`, not the intervening preview. The notes included toolbar, PDF and article capture fixes. A separate read confirmed that the summary included the complete notes and the simulated Release body matched them.
2. Ran `node tooling/extension-release-store.mjs verify` against the simulated GitHub release. Passed the resulting build binding to `upload` using synthetic authorization. With `1.17.9` live, the store trace was one `GET :fetchStatus` followed by one `POST :upload`. Read back the retained draft, release asset and original ZIP: all 1,455,263 bytes, SHA-256 `10f9d8108e26e3ea2a09c8ea30a60bdf40b25574817cfc81a3300dd87a052f25`. This identifies the test build, not a downloadable production release.
3. Repeated with an independent simulated `1.17.8` live version. The command failed after a status read with no draft written. In a separate lost-response case, the substitute stored the ZIP then threw. The command failed with an uncertain-outcome notice. Both commands on attempt 2 skipped without further API calls. The summary contained no synthetic token or private error text.
4. Walked through the release guide for initial activation, a skipped version, a lost response and shutdown. The operator checks ZIP eligibility, the prior release and any draft before activation, pauses automation before manual uploads and reconciles the latest desired release without publishing an obsolete version.

## Automated checks and review

- `pnpm test:extension-tooling`: 34/34 passed. Covers notes, source and ZIP identity, publication recovery, job gates, credentials, duplicate assets, async and stale responses, and non-replay across attempts.
- `pnpm test:ci`: 82/82 passed. `pnpm exec openspec validate --all --strict`: 208/208 passed. `git diff --check`: passed.
- **Bugs:** checked stable baseline ordering, later unrelated commits, publishing retries, preflight/asset integrity, pending drafts, status deadlines and missing responses. Fixed the synthetic detection checkout to include the new notes module. Added a cross-step binding and rerun regression test.
- **Security:** checked that Google authorization is limited to the protected production job, uses a pinned auth action with no credential file, and is passed only to the upload step. The store client restricts requests to the production item and two fixed endpoints, rejects redirects and suppresses raw response text. The Google scope also permits publication; the trust policy and code review remain essential.
- **Compliance:** checked all changed `extension-release` scenarios against the implementation and evidence above. No unresolved Important findings in the local review. No shipped UI, extension runtime, manifest version or installable package changes. No application UI acceptance required.

## First live check

After deployment and operator setup, inspect the first eligible main run and independently compare the Package tab's draft version to the GitHub tag. Confirm the published version has not changed and nothing was submitted. The status API does not reliably expose unsubmitted drafts. Keep a single package uploader, pause automation before a manual upload and check the dashboard before recovery.
