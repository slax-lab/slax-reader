# Tasks

## 1. Capture normalization

- [x] 1.1 Reproduce the duplicated title in the X Article capture tests using the current FxEmbed article format. Add controls for a different first heading, a matching later heading and a response without article content.
- [x] 1.2 Normalize the matching lead title in the FxEmbed capture path and run the X Article capture suite. Verify the bookmark title, source URL, byline, cover, section headings, article ending and provider fallback through the existing save path.

## 2. Local verification

- [x] 2.1 Save the reported X status into an isolated local Slax account using the local FxEmbed main build. Verify the saved HTML and browser heading count, capture the reader header and ending, and attach a runnable local preview. Record any upstream substitution and evidence in `validation.md`.
- [x] 2.2 Run focused API checks and `openspec validate --all --strict`. Record the change's verification and human hands-on acceptance before any task PR, then run the local Bugs, Security and Compliance review.

## 3. Desktop Saved state

- [x] 3.1 Make the desktop Saved state passive and remove its destination tooltip. Update DESIGN.md §7.5 and run the focused component tests for fresh saves, saved revisits, email receipts and mobile focus.
- [x] 3.2 Exercise the production component in a local preview with fixture responses. Verify click, keyboard, hover and receipt behavior in the desktop header, and check the 768px transition and 320px mobile behavior.
- [ ] 3.3 Record the change requester's hands-on acceptance and the local review before opening the combined draft PR.
