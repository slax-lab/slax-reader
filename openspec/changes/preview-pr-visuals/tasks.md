# Tasks

## 1. Trial

- [x] 1.1 Record real GitHub behavior for permissions, events, check runs, concurrency, uploads, rendering and anonymous reads in a sandbox (validation.md section 1).

## 2. Format

- [x] 2.1 Write `tooling/pr-visuals-format.mjs`: find the Key visuals section, locate or place the region, parse and render group markers, replace the region. Pure functions.
- [x] 2.2 Test it: text outside the region unchanged byte for byte, missing heading, repeated, unpaired and misplaced markers, markers inside code blocks and comments, a motion group renders a bare URL line.

## 3. Manifest and preview

- [x] 3.1 Write manifest and file validation: type by content, 10 MB limit, roles per kind, distinct pair files, paths inside the manifest directory, caption fields without markup. Report all errors at once.
- [x] 3.2 Write `tooling/pr-visuals.mjs` and add `pr:visuals` to the root `package.json` and the root script contract test. Preview only; `--publish` refuses.
- [x] 3.3 Test that no code path writes to GitHub: the test fake fails on any non-GET call.

## 4. Verification

- [x] 4.1 Run `pnpm test:ci`, `openspec validate --all --strict` and `git diff --check`.
- [x] 4.2 Preview against sandbox PRs #2 (existing region-like markers) and #4 (fork), and against a real `slax-reader` PR. Record output and confirm no write by comparing `updated_at` before and after.
- [x] 4.3 Run the local pre-push review from `REVIEW.md` and record it.