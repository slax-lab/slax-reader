# Tasks

## 1. Layout and preferences

- [x] 1.1 Extend existing snapshot layout and preference logic; unit-test default docking, independent widths, viewport clamping, auto-open precedence and failed storage.
- [x] 1.2 Update drag bounds and cleanup; test cancellation and crossing 768 px without stale listeners, cursor or preference writes.

## 2. Web reader controls

- [x] 2.1 Add the localized desktop toggle and overlay styles to the existing panel; component-test keyboard activation, retained tab instance, and mobile absence.
- [x] 2.2 Apply zero overlay push and unobstructed toolbar positioning; verify HTML reading-line stability, PDF scale and control visibility through resizing and collapse.

## 3. Verification

- [x] 3.1 Run focused tests and strict OpenSpec validation. Exercise personal and shared pages, draft and stream continuity, reload, desktop/mobile transition and reader themes; record results in validation.md and supply uncommitted screenshots.
- [x] 3.2 Review the final diff locally and with a scope-check subagent and Claude Opus 5.5 boundary review; resolve findings and rerun affected checks.
- [x] 3.3 Prepare the running UI for human hands-on acceptance and record the result before opening a PR.
