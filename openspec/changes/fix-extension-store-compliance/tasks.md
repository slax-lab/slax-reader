# Tasks

## 1. Production Chrome permissions

- [x] 1.1 Remove `sidePanel` from the WXT manifest source. Build a production-profile Chrome ZIP and confirm that its manifest omits the permission.
- [x] 1.2 Audit each remaining API permission, host pattern and content-script match in that ZIP against the design inventory. Test candidate removals or narrower scopes, including `activeTab`, `tabs`, broad HTTP(S) access and `file://`. Record a verified feature and justification for every retained grant and recheck the final packaged manifest.

## 2. Data flows and disclosures

- [ ] 2.1 Exercise the candidate in Chrome with synthetic content and a test account. Record the observed payload fields, collection triggers, destinations and local storage for sign-in and background status, webpage and PDF saves, reading and sharing actions, and both telemetry paths. Compare a background navigation without a save with an explicit save.
- [ ] 2.2 Trace the observed data through production services using repository evidence and service-owner confirmation where needed. Complete the inventory of actual recipients, storage, retention or deletion rules and user-directed disclosure. Verify any GA4 or uninstall-feedback integration against the production profile without exposing credentials or user data.
- [x] 2.3 Update the English and Chinese Reader privacy Markdown with the verified Extension disclosures, Limited Use statement and deletion instructions. Exercise both localized routes in a signed-out browser and check the rendered Extension section against the inventory.
- [x] 2.4 Prepare ready-to-enter Chrome Web Store copy for the single purpose, manifest permission justifications, every data-category selection, certifications, policy URL, and listing disclosure. Cross-check each field against the candidate ZIP, rendered policy and verified flows. Verify the draft disclosure against Chrome's pre-installation disclosure and informed-consent requirements.

## 3. Pre-merge verification

- [x] 3.1 Run the documented Extension type checks, tests and production packaging, the affected Web policy tests and Web checks, and `pnpm exec openspec validate --all --strict`. Record the results and any existing repository failures in `validation.md`. Confirm the full strict OpenSpec check passes before merge.
- [ ] 3.2 Load the candidate ZIP in Chrome for clean-install and update smoke tests. Exercise toolbar, shortcut and context-menu saving, the in-page panel, account changes and bridge recovery, bookmark status, and online and local PDF behavior with file access allowed and denied. Record inputs, outcomes and any substituted dependencies in `validation.md`.
- [x] 3.3 Prepare the running policy pages for human hands-on acceptance under `DESIGN.md` §10.2 and record the reviewer, date and any resulting changes before opening the task pull request. Obtain and record the change requester's Extension version decision before committing, pushing or handing off implementation. Run the local review in `REVIEW.md` and resolve Important findings.

## 4. Store readiness after release

- [ ] 4.1 Verify the stable release ZIP and checksum and read the deployed English and Chinese policy pages while signed out. Record the exact version and public policy URL used for the store review.
- [ ] 4.2 Have an authorized operator read back the current dashboard fields and record any differences, apply the reviewed copy, and check what users see and consent to before installation. Compare the saved draft with the stable ZIP and live policy and record the result before any resubmission.
