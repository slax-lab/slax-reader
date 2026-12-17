# Reader Appearance Implementation Plan

## 1. Preference values and design contract

- [x] 1.1 Define and test the two preference values in the client owners. Use `small | standard | large` for text size and `original | serif | sans-serif` for typeface. Cover untouched defaults, independent changes and clearing only the appearance overrides.
- [x] 1.2 Resolve the size scale relative to each renderer's existing prose sizes and choose device font fallbacks for Chinese and Latin text. Document the opt-in prose typography in the Web and Mobile profiles of `DESIGN.md`.

## 2. Web saved and public readers

- [x] 2.1 Add the localized entry to the existing reader menu on `apps/web/app/pages/b/[id].vue` and `apps/web/app/pages/s/[id].vue` for eligible HTML articles, including signed-out public reading. Cover keyboard navigation, visible focus, selected values, closing and focus return.
- [x] 2.2 Wire the controls to the existing browser-local preference mechanism. Pass resolved settings through `BookmarkArticleLocalFirst.vue` where used and apply them to the prose root in `BookmarkArticle.vue`. Cover client-side application in any eligible app-owned isolated prose renderer, immediate updates, refresh, a second article and reset. Verify that library and PDF presentation keep their existing behavior.
- [x] 2.3 Keep the current paragraph in view during reflow and leave initial restore and explicit navigation to their current owners. Extend focused article tests and exercise a mixed Chinese/Latin article with a mark, link and code sample. Check that changing and restoring typography preserves the mark, selection and link behavior.

## 3. iOS and Android reader

- [x] 3.1 Add the entry to the existing HTML More actions in `ReaderOverlays` and wire it through the reader interactions and `ReaderScreen.tsx`. Bind settings through the existing reader preference scope in `apps/mobile/src/data/preferences.ts`. Cover selection, native dismissal, cold reopen, a second article and reset. Verify the action is absent for PDFs.
- [x] 3.2 Pass the settings through `ReaderContent.tsx` into `ReaderWebView.tsx`. Apply saved settings on first render, including cached offline documents, and update the mounted article for subsequent changes. Test that changes preserve page identity and do not reprocess the HTML.
- [x] 3.3 Restore the visible passage after reflow using the WK scroll owner on iOS and the outer native scroller on Android. Test that the screen retains the passage and annotations on both platforms and that selection, links, code and embedded media remain usable.

## 4. Running verification and acceptance

- [x] 4.1 Run focused Web and Mobile tests, the Web typecheck and build, `pnpm mobile -- check`, `pnpm mobile -- bundle`, and `pnpm exec openspec validate --all --strict`.
- [x] 4.2 Exercise the delta-spec scenarios in running Web and native clients. Cover Web light, dark and e-ink at desktop, 768 px and the narrowest supported layout. Cover iOS and Android under light and dark system appearance, including cold reopen, cached offline reading, mixed-script rendering and a marked passage. Record results, evidence and any agent-verification gaps in `validation.md`.
- [x] 4.3 Prepare the running clients for requester hands-on acceptance before opening the pull request. Record acceptance and re-verify requested changes. Confirm the Mobile version decision before committing or handing off shipped changes, then complete the local pre-push review.
