# Tasks

## 1. Shortcut handling

- [x] 1.1 In `pages/b/[id].vue`, accept only Control+Shift+Z on macOS and toggle regardless of focus; verify with a test that Control+Shift+Z toggles from a textarea and Command+Shift+Z does not toggle
- [x] 1.2 On Windows/Linux, toggle from editable targets inside `aside.side-panel` and keep native behavior for editable targets elsewhere; verify with a test for both targets
- [x] 1.3 Blur a focused side-panel control when the shortcut closes the panel; verify in a test that focus leaves the panel after closing

## 2. Verification

- [x] 2.1 Run the Web unit tests, lint, typecheck, and `openspec validate --all --strict`; all pass
- [x] 2.2 In a running environment on macOS, open a snapshot, toggle the panel repeatedly with ⌃⇧Z while the AI Chat box auto-focuses, and confirm ⌘⇧Z redo works in the chat box; record evidence in `validation.md`
- [x] 2.3 Obtain the change requester's hands-on acceptance before opening the pull request
- [ ] 2.4 Confirm by hand that ⌘⇧Z redo still works in the article title editor (declared gap in `validation.md`; covered only by unit tests)
