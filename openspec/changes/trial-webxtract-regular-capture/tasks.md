# Tasks

## 1. Ordinary page extraction

- [x] 1.1 Derive trial membership at dispatch from the existing Beta email check and snapshot ownership. Test eligible URL, inline and sync saves, missing or mismatched context, empty list, imports and older jobs in dispatch and Workflow tests.
- [x] 1.2 Pin the Slax fork at 3049042, load the rich extractor lazily and adapt safe markup to the existing parse result. Test multiple blocks, links, code, images, metadata and unsafe markup with the actual package.
- [x] 1.3 Apply the trial only to regular captures including browser recovery. Assert zero calls to legacy parsers and scoring on success, error and empty body; the latter two fail before publication. Check control scoring, notice guards and dedicated sources including Twitter/X.

## 2. Local verification

- [x] 2.1 Run API generation, typecheck, lint, build, API tests including `pnpm api -- test test/script/layerArchitecture.test.ts`, applicable local HTTP and integration smoke, and `openspec validate --all --strict`. Review generated output and the bundled Worker. The independent collection pagination smoke failure also reproduces on the base; see `validation.md`.
- [x] 2.2 Exercise the scenarios in an isolated local runtime with Beta and control accounts. Capture real pages including MDN Closures (zh-CN), Go Slices and How to Do Great Work; read back stored HTML and text independently and compare opening, middle, end, code, links and images against source and extractor output. Record where content is lost.
- [x] 2.3 Record results, actual dependencies and any blocking obstacles in `validation.md` and review the final diff against `REVIEW.md`.
