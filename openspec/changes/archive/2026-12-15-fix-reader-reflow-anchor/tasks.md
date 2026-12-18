# Tasks

## 1. Reflow anchor

- [x] 1.1 Add a composable in `apps/web/app/composables/` that keeps a text-position anchor at the reading line (with a block-fraction fallback), observes the prose element's width with `ResizeObserver`, corrects the window scroll in the observer callback, yields and recaptures whenever `scrollY` differs by more than 1 px from the value it last wrote or observed, and stays inactive at the top of the page. Verify with unit tests covering width-only filtering, the top dead zone, sub-pixel differences of its own writes staying within tolerance, and an external `scrollY` change during a width change producing no correction for that frame and holding the new position afterwards.
- [x] 1.2 Mount the composable in the HTML article component used by `/b/[id]` and `/s/[id]`, and disable it for PDF bookmarks. Verify with a unit test that it is not mounted for a PDF detail, and that `pnpm --filter @apps/slax-reader-dweb typecheck`, `lint`, and `test` pass.

## 2. Browser regression

- [x] 2.1 Add a browser harness under `apps/web/tests/fixtures/` that source-compiles the snapshot layout and article CSS, and measures how far the top reading line moves per frame for panel open, close, drag-resize, window resize, the wide `free` layout, and scrolling at the top. Add cases that call `scrollIntoView` mid-transition with `behavior: 'auto'` and with `behavior: 'smooth'`, and a wheel scroll mid-transition. Verify that the plain width cases stay within 2 px, that the jump cases end at the jump destination and the smooth scroll is not cancelled, and that the wheel case follows the scroll, in Chromium and WebKit. Verify that `node --check` passes on the harness.

## 3. Verification and acceptance

- [x] 3.1 Exercise the running Web app against the spec scenarios that need no saved state: panel open and close, drag-resize, window resize, scrolling during a transition, and a jump to a passage while the panel opens. Confirm that PDF and text-size behavior is unchanged from the baseline measured in the proposal. Record the results in `validation.md`.
- [x] 3.2 Obtain the change requester's hands-on acceptance on the running Web app (`DESIGN.md` §10.2) before opening the pull request, and record it in `validation.md`.
- [ ] 3.3 With an owner session, open an article with a saved reading position and an article from a `?highlight=` link, each with the side panel opening automatically. Verify that the page settles at the saved position or the highlight and is not pulled back, and record the results in `validation.md`.
  Closed without verification by the change requester's decision on 2026-12-15, after PR #830 merged: the saved-position and `?highlight=` startup flows were not exercised in a running app. They rely on the same yield rule that the unit tests and the mid-transition jump cases cover. This is an accepted gap, not a pending release obligation.
