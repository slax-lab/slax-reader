# Web panel overlay verification — 2026-12-31

## Automated checks

- `pnpm --dir apps/web run typecheck` passed. `pnpm --dir apps/web exec vitest run SnapshotToolbars SnapshotSidePanel useSidePanelPreference AppIcon SnapshotChatPanel snapshotPanelShortcut reflow pdf`: 179 tests, 15 files passed after review fixes.
- Changed-file ESLint, `git diff --check`, `pnpm icons:check` (63 icons) and `openspec validate --all --strict` (232 items) passed.

## Running Web reader

Used the opt-in reader-startup Nuxt layer on 127.0.0.1:3482, headless Chrome and Playwright. Account, article, summary, two chat stream chunks and API responses were synthetic. The UI, article renderer, chat components and PDF.js ran in the browser. Images are supplied separately, not committed.

- At 1440×900, the article started at x=334 closed, x=114 docked and x=334 after pressing Enter on the mode button. Dragging to 1376 left 64 px and hid the bottom bar. Shrinking to 1024 constrained the width to 960 and restoring the window restored 1376. Dragging and closing in overlay preserved scrollY=1150. Switching to docked at 1100 rewrapped the column from 772 to 592 px; the final reading character moved 0.344 px (endpoint measurement, not a per-frame trace).
- Checked light, dark, e-ink, drag across 768, mobile sheet at 375, return via 769, short desktop rail at 930×340 and keyboard activation. Entering mobile retained the existing auto-collapse. Draft value and textarea identity survived toggling, and both streamed chunks appeared across a switch. A new document restored overlay 740 and docking 500. A saved overlay with no open intent stayed closed at 1800.
- Browser-generated PDF: the canvas remained 772×999 at x=334 with the panel closed, overlay 740 and overlay 1376. The PDF rail disappeared when obstructed and returned after narrowing.
- Share verification boundary: the local fixture lacks the Cloudflare share lookup binding; requesting `/s/slowread` returned 502. Playwright substituted the 302 to `/b/reader-outline`. The anonymous canonical reader showed only the permitted analysis tab and switched between 740 and 500. This verifies the visitor UI, not live share resolution. A configured share backend and valid code would allow the unmodified redirect to be checked.

## Review and acceptance

- Bugs: scope subagent flagged short-height clipping and stale shared open state. Added short-height rail scrolling and synchronized share-page state on mount. Claude Opus 5.5 reviewed the implementation diff; gated the startup decision until mount, limited toolbar transition suppression to dragging and verified the existing prose ResizeObserver handles rewrap without another watcher.
- Security: no new network calls, dependencies, queues or backend changes. Browser storage holds only layout preferences. Compliance: `web-panel-overlay` reviewed against the proposal and scenarios.
- On 2026-12-31 the change requester accepted the reader interaction and requested replacing the copy-like icon, then reducing its weight to match collapse. After the live preview and comparison captures, the requester accepted the smaller outlined controls and requested a PR. Both retain 44 px hit targets. The final Chrome run repeated the scenarios above without page errors; the generated icon registry check passed.
