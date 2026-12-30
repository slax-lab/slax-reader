# Validation

Recorded on 2026-12-21 (base `origin/dev` 550e73c2). The site run below was repeated on the final code, after the review rounds; earlier tuning runs on 2026-12-18 are summarized at the end.

## Automated checks

- `pnpm test:ci`: 112 passed. It includes `tooling/release-notes.test.mjs` (28 tests, including the Google Play draft against a mocked Android Publisher API, including extending a same-day entry and malformed model output): pull-request detection, Mobile file counts, published baselines, every validation rule (including English platform names), citation coverage including omitted sections, item order, structure-only selection checks, per-platform limits, platform claims (explicit one-platform statements, shared-only changes, native-only changes), wording-only copy edits, translation checks (fixed names, localized Browser Extension names, punctuation, platform names), slax-home file layout including fix-only sections, fix-only App platform files, and published named fixes, App texts with opener and closers, the Google Play limit, App Store config updates, App Store Connect token signing, and build selection against a mocked API with no review submission.
- `pnpm test:preflight`: 144 passed locally. In CI the Node 26.12.1 leg once failed `tooling/web-pages-deploy.test.mjs` ("interrupted publication cleans the entire staging directory", an `AbortError` timing assertion in a file this change does not touch) and passed when the failed job was rerun.
- `openspec validate --all --strict`: 208 passed.
- `tooling/ci-workflow.test.mjs` covers the `notes` job, the `site` and `app-store` jobs of `release-notes.yml` (push-only App Store job, token passed to generation), and that no review submission is called.

## Running-environment exercise (current code)

The model calls ran through `RELEASE_NOTES_LLM_COMMAND="kimi -m slax/deepseek-flash --output-format text -p"` instead of the DeepSeek HTTP API, because `DEEPSEEK_API_KEY` exists only as a GitHub secret. Git history (`origin/main` 7a80c2d3, `origin/dev`), GitHub pull request bodies, the live slax-home changelog, and the live App Store state were real.

- **Fail-closed check:** the first site run on the current code stopped with "copyedit still fails after 4 attempts" because copy editing kept naming the browser extension inside Extensions items, which the new English platform check rejects; nothing was written. Copy editing now receives each item's list and the site rule, and the rerun passed.
- **Site notes** (`site --head origin/main`): baselines from slax-home `main` — Extensions 1.17.7 (tag `ext-v1.17.7`), App and Web 1.0.37 (commit d85fce7a); `main` now carries Extensions 1.17.11 and App 1.0.39. Every stage was accepted on its first attempt. Output: Extensions — PDF saving from the toolbar popup with progress after closing, popup polish, generic fix; App — one iOS-only experience item (the shared and Android lists held only the generic fix line and were not published); Web — 「发现」, 「继续阅读」, 「阅读日历」, the Alt/Option sentence selection, and a fix line.
- **Final-code site run:** with the review fixes (per-section citation coverage, `source` frontmatter, fail-closed slax-home reads, hotfix propagation filtering, shortening revalidation), selection and translation passed on the first attempt; copy editing took four attempts and two items stayed unclear after two review rounds, so they were published as drafts under "Needs human review" in the summary. Every generated file carries `source: "7a80c2d3…"`, and the files passed slax-home `check-completeness` (0 errors) and `pnpm build`, rendering `v1.0.39 · iOS · Web` and `v1.17.11 · Extensions` cards.
- **slax-home build:** the files (`2026-12-18-app-v1.0.39-ios.md`, `2026-12-18-v1.0.39-web.md`, `2026-12-18-v1.17.11.md`, 11 locales each) were copied into a clean slax-home checkout of `main`; `scripts/i18n/check-completeness.ts` reported 0 errors and `pnpm build` completed. `/zh-Hans/reader/changelog/` renders a `v1.0.39 · iOS · Web` card and a `v1.17.11 · Extensions` card above the existing `v1.17.7`. The checkout was restored.
- **App notes for a main release** (`app --build 814 --live-build 813`): the range ended at the `dev` commit that set build 814 (#809, #887); iOS text `Ciallo～(∠・ω< )⌒☆ / - 修复了一些已知问题。 / - 吃了碗南宁老友粉`.
- **Unauthenticated slax-home reads:** without `SLAX_HOME_TOKEN` the site job reads slax-home's public API anonymously (the slax-reader `GITHUB_TOKEN` cannot read it); the contents listing and open-pull-request queries return 200 without authentication.
- **slax-home baselines after the third review round:** reading the live slax-home `main` listing (52 English entries) newest first until every platform group was found fetched 12 entries and resolved App `2026-12-03-app-v1.0.37.md`, Web `2026-12-03-v1.0.37-web.md`, and Extensions `2026-12-08-v1.17.7.md`, the same baselines as the site run.
- **Copy-edit budget rework:** after separating rule-violation attempts from review rounds, an App run (`app --build 814 --live-build 813`) passed select, copy edit, review, and translate on the first attempt; it wrote the generic line as 修复若干已知问题。, which led to recognizing the generic fix line by its subject.
- **Release detection:** `app-release` reports `changed: true` for promotion 583c4f35, which brought build 813 to `main`, and `changed: false` with an empty pushed-before commit (manual runs).
- **App Store config:** `apple-metadata` applied to a pulled `store.config.json` (zh-Hans, en-US) changed only `apple.version` and the two `releaseNotes` values.
- **Live App Store state:** `eas submit:status --platform ios --json --non-interactive` reported live 1.0.38 (813) and TestFlight 1.0.39 (814), using "App Store Connect API Key from EAS credentials service".
- Kimi Code sessions created by these runs were deleted.

## Live store run (2026-12-21, local `eas login` session)

At the change requester's request, the App Store and Google Play steps ran against the real stores from this machine for 1.0.39 (814), using eas-cli 24.13.0 with the local EAS session (the script reads it through eas-cli's own session manager when `EXPO_TOKEN` is absent):

- `app --build 814 --live-build 813` generated the notes.
- `eas metadata:pull` showed the live 1.0.38 and no editable version. The first `eas metadata:push` created App Store version 1.0.39 but App Store Connect rejected the release notes: "can't contain the following character(s): ☆" and "must not contain markup language" (the `<` in the opener). It also deleted and re-uploaded every screenshot because the pulled config listed them; the screenshots were unchanged afterwards (6 zh-Hans, 9 en-US). Trials showed `★` and `✧` are rejected too and `Ciallo～(∠・ω＜ )⌒` is accepted. The code now uses that opener for App Store and TestFlight text, fails on characters App Store Connect rejects, and removes `screenshots`/`previews` before pushing.
- With the fixed code, notes were regenerated, `apple-metadata` produced a config without media keys, and `eas metadata:push` updated the version, both localizations, and review details with no screenshot changes. `select-build` attached build 814. A fresh `eas metadata:pull` shows 1.0.39 with the generated zh-Hans and en-US release notes and the original screenshots. Nothing was submitted for review.
- `play-draft` read the EAS-stored service account and passed the internal-track, listing, and production-track reads and the draft update, but Google Play refused the commit with 403 "The caller does not have permission"; the edit was deleted, so Play is unchanged. The service account needs production release permission in Play Console. The command now explains this.
- After the change requester granted that permission, `play-draft` committed: a read of the production track shows a `draft` release `1.0.39 (814)` for version code 814 with zh-CN and en-US notes (`Ciallo～(∠・ω< )⌒☆` … `吃了碗柳州螺蛳粉`), and the live `completed` 1.0.38 (813) release unchanged. Nothing was sent for review.

## Earlier tuning runs (2026-12-18)

Five site runs and three App runs on earlier code found and led to fixes for: documentation files placing a pull request on a platform, wording checks during selection exhausting attempts (selection is now structure-only), missing citation coverage, fix-only sections being published, and copy editing dropping a key fact.

## `--what-to-test` removal (2026-12-30)

- Mobile release runs `51525191191` (1.0.40 (815)) and `52463328140` (1.0.41 (816)) failed at "Scheduling iOS submission": "This submission specified the `changelog` parameter. Changelog submission is currently available for Enterprise plan only." Android submissions were scheduled. iOS build `55b765b1-8fc5-498a-99ac-2542bcc1b0b0` finished but never reached TestFlight, so the `main` run `52495912551` reported `proceed=false` for 816.
- The trigger now passes no notes; the next build-number bump on `dev` exercises it.

## Not verified

- DeepSeek HTTP calls from GitHub Actions (`DEEPSEEK_API_KEY`, `deepseek-flash`, JSON mode): first exercised by the first workflow run.
- `open-site-pr` against slax-home: opening a slax-home pull request is an external action; the first `main` run with `SLAX_HOME_TOKEN` exercises it.
- The `app-store` job with `EXPO_TOKEN` in GitHub Actions: the same App Store commands ran locally with the `eas login` session (see the live run).
- Translation quality in locales other than zh-Hans, zh-Hant, en, and ja was not reviewed by native speakers.
