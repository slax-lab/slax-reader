# Tasks

## 1. Popup feedback

- [x] 1.1 Reproduce the saved-to-readable flash, then keep the acknowledged save treatment through the transition. Verify the transition frame by frame and confirm a real processing failure still restores the retry action.
- [x] 1.2 Render an accessible loading indicator in the primary slot. Verify delayed lookup on a reader tab, the resolved Already saved status, retry after failure, and reduced motion.
- [x] 1.3 Add vertical hover padding to the reminder. Compare the popup and primary slot dimensions before and after and verify reminder truncation and keyboard focus.

## 2. Verification and delivery

- [x] 2.1 Run Extension automated checks and strict OpenSpec validation. Exercise the toolbar popup in Chromium and record the three outcomes, related smoke results, and any limits in validation.md.
- [x] 2.2 Capture a short transition recording and before/after screenshot pairs for loading and reminder hover. Obtain and record human hands-on acceptance of the running UI before opening the pull request.

Attach the recording and both screenshot pairs when opening the pull request.
