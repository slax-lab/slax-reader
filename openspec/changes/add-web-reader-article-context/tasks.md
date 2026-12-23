# Tasks

## 1. Article context state

- [x] 1.1 Add a composable that tracks title visibility, body headings (`h2`/`h3`), current section, and the shared page read fraction, and re-collects headings when the body re-renders
- [x] 1.2 Unit-test current-section and percentage calculation, including no-heading and before-first-heading cases

## 2. Top bar and card

- [x] 2.1 Add a center slot to `SnapshotTopBar` and render the non-interactive title on `/b/[id]`, hidden at 768px and below
- [x] 2.2 Add the article info button and card (source, title, current section, percentage, progress bar, table of contents) with disclosure accessibility, Escape and outside-click close, and focus return
- [x] 2.3 Implement section jump with e-ink-aware scroll behavior
- [x] 2.4 Add locale strings for every Web locale
- [x] 2.5 Component tests: card does not open on hover; no table of contents without headings; jump and Escape behavior. Title click and selection not scrolling is verified in the running environment (`validation.md`), not by a component test

## 3. Verification

- [x] 3.1 Exercise owner bookmarks with and without headings in light, dark, and e-ink at desktop, 768px, 375px, and 320px; record evidence in `validation.md`. PDF, YouTube or podcast, and visitor views are declared gaps there
- [x] 3.2 Run `openspec validate --all --strict` and the Web test suite
- [x] 3.3 Hands-on acceptance by the change requester (`DESIGN.md` section 10.2)