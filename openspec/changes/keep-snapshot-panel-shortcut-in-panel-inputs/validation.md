# Validation

## Automated checks

- `vitest run` over `tests/unit/{utils,pages}` and `tests/unit/components/{Chat,Snapshot}`: 77 files, 1009 tests passed (run with `NODE_OPTIONS=--no-experimental-webstorage` under Node 26).
- New `tests/unit/utils/snapshotPanelShortcut.spec.ts`: macOS Control+Shift+Z is accepted from the chat textarea, an outside input, and body; macOS Command+Shift+Z is never accepted; Windows/Linux Ctrl+Shift+Z is accepted from side-panel fields and non-editable content and rejected from editable fields outside the panel; other modifiers and keys are rejected; focus release only blurs controls inside the side panel.
- `eslint` on changed files, `vue-tsc --noEmit`, and `openspec validate --all --strict`: pass.

## Running environment and hands-on acceptance

On 2026-12-19 the change requester ran this branch locally on macOS (local API Workers, local PowerSync, Web dev on `localhost:3000`) with a local test account and a locally saved test article. The account was given a local Pro period directly in the local database because the local API does not receive Stripe webhooks without `stripe listen`.

- Pressing ⌃⇧Z several times in a row opened and closed the side panel on every press while the AI Chat box auto-focused on opening.
- In the AI Chat box, ⌘Z undid typing and ⌘⇧Z redid it, and the side panel did not change.
- The requester accepted the change.

## Declared gaps

- Windows and Linux behavior (Ctrl+Shift+Z inside versus outside the side panel) was verified by unit tests only.
- Redo in the article title editor was not exercised by hand.
- A headless Chromium run against the same page could not open the side panel even by clicking its Chat button, so it produced no evidence either way; the requester's own browser behaved normally.
