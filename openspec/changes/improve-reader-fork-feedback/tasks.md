# Tasks

## 1. Review the interaction

- [x] 1.1 Incorporate the change requester's preview feedback in the proposal, design and deltas, and record approval before implementing dependent behavior.

## 2. Qualify and deliver the receipt

- [x] 2.1 Propagate the optional public save intent through direct submission and sign-in continuation to authenticated admission. Cover account creation time, the exact 24-hour cutoff, own sources and ordinary URL submissions.
- [x] 2.2 Deliver one eligible receipt per account and source after successful publication through the existing mail transport and record provider acceptance on the copy's metadata. Verify fresh copies, reuse of an existing bookmark, failed-then-successful attempts, distinct articles and workflow replay with a captured provider.
- [x] 2.3 Implement localized plain-text receipts and deliverable account address selection. Verify both subjects, titled and untitled bodies, the fixed home link, missing recipients and provider failures.
- [x] 2.4 Return the viewer's copy UUID from add_url and private viewer metadata so the reader can follow it through PowerSync. Verify account changes and anonymous responses.

## 3. Implement reader feedback

- [x] 3.1 Split admission, copying, success and retry states in the reader save controller, driven by the synchronized copy row. Exercise sign-in continuation, a reused copy, route changes, a slow copy and a document without a local database.
- [x] 3.2 Build the single desktop header action and mobile bottom card with shared state and both locales. Update DESIGN.md §7.5 and exercise notes, media, safe area and panel coexistence.
- [x] 3.3 Add the one-time success transition, secondary saved-articles link and independently updating sent line. Verify late email acceptance, unavailable mail, reduced motion, e-ink, focus and live announcements.

## 4. Verify and deliver

- [x] 4.1 Run affected contract, API and Web tests, type checks and strict OpenSpec validation. Record results including a real local save with captured outbound mail in validation.md.
- [x] 4.2 Exercise the two locales, three themes, 320px, the 768px boundary and desktop, with the normal account and login-continuation flows. Prepare the running UI for requester hands-on acceptance and record any requested fixes.
- [x] 4.3 Check package-version applicability for affected clients and complete the repository's local pre-push review before opening the task PR.
