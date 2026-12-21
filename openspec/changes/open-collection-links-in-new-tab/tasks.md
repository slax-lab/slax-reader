# Tasks

## 1. New-tab collection links

- [x] 1.1 Change the Inbox header "View collection" action in `BookmarksPage.vue` to an anchor with the existing entry-attributed URL, `target="_blank"`, and `rel="noopener"`, keeping Renew unchanged; verify with a unit test that asserts the anchor `href`, `target`, and `rel`
- [x] 1.2 Change the starred card "View collection" action in `StarredSharePrompt.vue` to an anchor with `target="_blank"` and `rel="noopener"`; update `StarredSharePrompt.spec.ts` to assert the anchor attributes and run it

## 2. Stable subscribed control

- [x] 2.1 Make `SubscribeCollectionButton` reserve its revealed width so hover and focus-visible reveal unsubscribe without changing its layout size; verify in the running app that hovering on a collection page with a wrapping title causes no title re-wrap or flicker
- [x] 2.2 Regression-check the control on Discover and at a narrow collection-page viewport in the default light theme; record results
- [ ] 2.3 Regression-check the control in dark and e-ink themes (declared gap in `validation.md`)

## 3. Verification

- [x] 3.1 Run the Web unit tests, lint, and typecheck for `apps/web` and `openspec validate --all --strict`; all pass
- [x] 3.2 Exercise both links and the hover in a running environment and record evidence in `validation.md` per `docs/DEFINITION-OF-DONE.md`
- [x] 3.3 Obtain the change requester's hands-on acceptance (`DESIGN.md` §10.2) before opening the pull request