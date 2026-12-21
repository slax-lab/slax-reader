# Validation

Recorded on 2026-12-18 in the `feat/automate-release-notes` worktree at `origin/dev` c275d22f.

## Automated checks

- `pnpm test:ci`: 105 passed. It includes `tooling/release-notes.test.mjs` (21 tests, including omitted-section coverage and item order, including App Store Connect token signing and build selection with a mocked API) covering pull-request detection, Mobile file counts, published baselines, every validation rule, citation coverage, structure-only selection checks, per-platform limits and platform claims, wording-only copy edits, translation checks, slax-home file layout (including skipping fix-only sections), App texts with opener and closers, the Google Play limit, and App Store config updates.
- `pnpm test:preflight`: 144 passed.
- `tooling/ci-workflow.test.mjs` covers the new `notes` job, the `site` and `app-store` jobs of `release-notes.yml`, and that no review submission is called.
- `openspec validate --all --strict`: 204 passed.

## Running-environment exercise

The model calls ran through `RELEASE_NOTES_LLM_COMMAND="kimi -m slax/deepseek-flash --output-format text -p"` instead of the DeepSeek HTTP API, because `DEEPSEEK_API_KEY` exists only as a GitHub secret. Everything else used real inputs: Git history, GitHub pull request bodies, the live slax-home changelog, and the live App Store build.

- **Live App Store build:** `eas submit:status --platform ios --json --non-interactive` (logged-in EAS account, EAS-stored App Store Connect key) reported live 1.0.38 (813) and TestFlight 1.0.39 (814).
- **App notes** (`app --head origin/dev --live-build 813`): range 3a9bb97f..origin/dev; pull requests #809, #834, #887. The first run produced an iOS experience item and a fix item; it showed that documentation-only #834 was counted as Mobile because it touched a README under `apps/mobile/`, so documentation files are now ignored for platform assignment. The rerun excluded #834 and produced `Ciallo～(∠・ω< )⌒☆ / - 修复了一些已知问题。 / - 吃了碗南宁老友粉` for iOS. Stages: select, copy edit, review, translate, all accepted on the first attempt.
- **Site notes** (`site --head origin/main`), five runs while tuning, the last on the final code: baselines from slax-home `main` — Extensions 1.17.7 (tag `ext-v1.17.7`), App 1.0.37 and Web 1.0.37 (commit d85fce7a). Sections: Extensions #825 #826 #847; App #809; Web 22 pull requests. Findings fixed during the runs: wording checks during selection used all four attempts (selection is now checked for structure only); missing citations were not detected (now required); a fix-only App section was published (now skipped); copy editing once dropped the key fact of the PDF change (the copy-edit prompt now keeps every fact and reserves 新增 for new capabilities). Final run: selection accepted first time, copy editing on the second attempt, review and translation first time. Output: Extensions — 新增工具栏弹窗收藏 PDF 功能，关闭弹窗后仍可查看结果。 / 优化了工具栏弹窗的样式和收藏进度提示。 / 修复了一些已知问题。; Web — 「发现」, 「继续阅读」, 「阅读日历」, Passkey login, and the generic fix line.
- **slax-home build:** the final files (`2026-12-17-v1.17.9.md` and `2026-12-17-v1.17.9-web.md` in 11 locales) were copied into a clean slax-home checkout of `main`; `scripts/i18n/check-completeness.ts` reported 0 errors and `pnpm build` completed. The rendered `/reader/changelog/` and `/zh-Hans/reader/changelog/` cards show `v1.17.9 · Web · Extensions` with both sub-sections. The checkout was restored afterwards.
- **App notes for a main release** (`app --build 814 --live-build 813`): the range ended at the `dev` commit that set build 814 (pull requests #809, #887), and generation passed on the first attempt.
- **Release detection:** `app-release` reported `changed: true` for promotion 583c4f35, which brought build 813 to `main`, and `changed: false` for promotion 40faf292.
- **App Store config:** `apple-metadata` applied to a pulled `store.config.json` (zh-Hans, en-US) changed only `apple.version` (1.0.39) and the two `releaseNotes` values.
- Kimi Code sessions created by these runs were deleted.

## Not verified

- DeepSeek HTTP calls from GitHub Actions (`DEEPSEEK_API_KEY`, `deepseek-flash`, JSON mode): first exercised by the first workflow run.
- `open-site-pr`: no `SLAX_HOME_TOKEN` is available locally, and opening a slax-home pull request is an external action; the first run with the token configured exercises it.
- `eas metadata:push` and `select-build` against App Store Connect: not run, because they write the production listing and no API key is available locally; the first `app-store` run on `main` must be checked in App Store Connect. `select-build` is covered by unit tests with a mocked App Store Connect API and a token signature test; the eas-cli 24.13.0 modules it uses to read the EAS-stored key load and export the expected functions, and the same lookup is what `eas submit:status` used successfully ("Using App Store Connect API Key from EAS credentials service"). The lookup with `EXPO_TOKEN` itself was not run locally because no `EXPO_TOKEN` is available here.
- `eas build --what-to-test` in the trigger: exercised by the next Mobile build-number bump.
- Translation quality in locales other than zh-Hans, zh-Hant, en, and ja was not reviewed by native speakers.
