# Tasks

## 1. Sidebar stacking

- [x] 1.1 Make the actual injected sidebar host establish the intended stacking context. Verify the host's computed styles in Chromium and that print still hides the sidebar.
- [x] 1.2 Exercise the unpacked Extension on the reported Anthropic article at an overlapping scroll position. Verify the tip is visible and dismissible at the same point previously hit by the article link, ordinary page links outside the sidebar remain interactive, and the collection popup keeps precedence in an overlapping viewport.

## 2. Verification and acceptance

- [x] 2.1 Run the Extension checks and strict OpenSpec validation. Record the browser configuration, saved-state source, before and after evidence, and any gaps in `validation.md`.
- [x] 2.2 Prepare the running Extension for the change requester's hands-on check and record acceptance in `validation.md` before opening a pull request.
- [x] 2.3 Verify the review correction using the Extension's selection menu on LTR, RTL, centered-root, and top-margin pages before and after scrolling. Recheck the reported tip overlap and collector precedence, and record the results in `validation.md`.
