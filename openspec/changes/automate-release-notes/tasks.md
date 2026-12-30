# Tasks

## 1. Generator

- [x] 1.1 Add `tooling/release-notes/` prompts and fixed App lines, and `tooling/release-notes.mjs` with `site`, `app`, `open-site-pr`, and `apple-metadata` commands; verify with `node tooling/release-notes.mjs --help`.
- [x] 1.2 Implement range collection from slax-home entries, tags, Mobile version commits, and the live App Store build; verify with unit tests for baselines, pull-request detection, product and Mobile file classification, and with local runs on real history.
- [x] 1.3 Implement staged generation with validators and bounded retries; verify with unit tests that each rule rejects a violating item and accepts a compliant one.
- [x] 1.4 Implement rendering of slax-home files, iOS and Android texts, the run summary, and App Store config updates; verify with unit tests for file names, frontmatter, closers, the 500-character limit, and App Store config updates, and the run summary with local runs.
- [x] 1.5 Add the tests to `pnpm test:ci` and run it.

## 2. Workflows

- [x] 2.1 Add `.github/workflows/release-notes.yml` (push to `main`, manual dispatch with dry run) that generates site notes, uploads them, and opens or updates the slax-home pull request when `SLAX_HOME_TOKEN` is set; verify with a workflow test.
- [x] 2.2 Add a notes job to `.github/workflows/mobile-eas-build.yml`, pass iOS notes to `--what-to-test`, publish Android notes in the summary, and keep the trigger independent of notes failures; update `tooling/ci-workflow.test.mjs`.
- [x] 2.5 Remove the notes job and `--what-to-test` from `.github/workflows/mobile-eas-build.yml` after EAS rejected the iOS submission changelog outside the Enterprise plan; update `tooling/ci-workflow.test.mjs` and the docs.
- [x] 2.4 Add the `play-draft` command and workflow step (Google Play draft production release with release notes, EAS-stored service account, never sent for review); verify with a mocked Android Publisher API test and the workflow test.
- [x] 2.3 Add the `app-store` job to `release-notes.yml` (EAS Metadata version and release notes, build selection with the EAS-stored App Store Connect key, no review submission) with `app-release`, `app --build`, and `select-build` commands; verify `select-build` with unit tests, the job with workflow tests, and `app-release` and `app --build` with local runs on real history.

## 3. Documentation

- [x] 3.1 Add `docs/release/RELEASE-NOTES.md` (rules, configuration, secrets, manual steps) and update `docs/CI.md` and `docs/mobile/release.md`.

## 4. Verification

- [x] 4.1 Run a local end-to-end site and app generation on real history with `RELEASE_NOTES_LLM_COMMAND`, build the site files in a slax-home checkout, and record the results in `validation.md`.
- [x] 4.2 Run `openspec validate --all --strict`, `pnpm test:ci`, and the local pre-push review in `REVIEW.md`.
