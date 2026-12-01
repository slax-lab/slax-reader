# Tasks

## 1. Timestamp mapping

- [x] 1.1 Reproduce the HTML comment offset in a non-UTC DOM test and cover unzoned UTC, explicit UTC, and explicit-offset comments and replies.
- [x] 1.2 Normalize the supported timestamp forms in Mobile annotation mapping. Verify HTML and PDF map to the same instant and that a locally created HTML comment retains its display after synchronization.

## 2. Comment author labels

- [x] 2.1 Cover named, unnamed, and profile-hidden comments and reply targets in the mounted comment panel.
- [x] 2.2 Resolve and localize the visible author label using the authenticated Reader author ID. Suppress the author label in profile-hidden reply targets.

## 3. Verification and review

- [x] 3.1 Run the Mobile checks and strict OpenSpec validation. Exercise the HTML and PDF comment panel in a running Mobile fixture and record the evidence or an agent verification gap.
- [x] 3.2 Review annotation threading and permissions for regressions and record the Mobile version decision.
- [ ] 3.3 Record human hands-on acceptance before opening the pull request.
