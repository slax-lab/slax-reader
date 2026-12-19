# Design

## Context

`/b/[id]` renders the article through `BookmarkArticle.vue`; the title is `h1.article-title` and the body is `.html-text`. The fixed `SnapshotTopBar.vue` has left and right slots, and the page fills them with the brand, theme switcher, fork, share, and more-menu controls. The requirements come from an approved clickable demo (see the proposal).

## Goals / Non-Goals

- Goal: title, current section, progress, and section navigation without moving the reading position implicitly.
- Non-goal: `/s/[id]`, Extension, Mobile, a persisted reading position, or AI-outline integration.

## Decisions

- **Title visibility.** The same `requestAnimationFrame`-throttled passive scroll measurement that computes the current section also checks whether the bottom of `h1.article-title` is at or above the header bottom. One measurement pass keeps the title, section, and percentage consistent within a frame.
- **Top-bar title markup.** A non-interactive `<span>` in a new center slot of `SnapshotTopBar`, hidden with CSS at 768px and below. A span rather than a button keeps it selectable and gives the click no action, which enforces the no-scroll requirement structurally.
- **Headings.** Collect `h2` and `h3` from the rendered body after it mounts and whenever the body re-renders (body key changes, YouTube or podcast article swaps). The demo used these two levels. Risk: articles that use only `h1` or `h4` for sections show no table of contents; implementation records how common this is on sample bookmarks and raises it if material.
- **Current section.** The last collected heading whose top is at or above the header bottom plus 24px, computed in a `requestAnimationFrame`-throttled passive scroll listener. Before the first heading, the card shows no current section.
- **Read percentage.** Use the same definition as the Inbox Continue reading strip (`web-continue-reading`): `scrollY / (document scrollHeight - viewport height)`, the value `useReadingPosition` already stores. Extract that formula into one shared function called by both `useReadingPosition` and the card, so the number on a Continue reading card matches the card after the position is restored. The card computes it live on scroll instead of reading the stored value, because visitors have no stored value and the stored value is throttled. The card rounds to the nearest whole percent; the Continue reading strip additionally clamps to 1-99 because it only lists partially read bookmarks. Known limit: content below the body (footer) keeps the value under 100% until the page end; a future change to the definition must change the shared function, and therefore both surfaces, together.
- **Section jump.** `window.scrollTo` to the heading's top minus the header height plus a small gap; `behavior` is `auto` in e-ink and `smooth` otherwise.
- **Card.** A disclosure: the button carries `aria-expanded` and `aria-controls`; the card is a non-modal region with a heading. Escape and outside click close it and return focus to the button. At 768px and below the card spans the width minus 12px margins. Styling uses existing `--slax-*` tokens only.
- **Strings.** New keys for the button label, "current", and "read %" in every Web locale.

## Risks / Trade-offs

- The extra top-bar icon adds width on narrow screens; on 320px with the fork button present, the existing compact rules for the top bar must still fit. Verify at 320px with a visitor account.
- PDF bookmarks render through a different viewer; the title and card still apply, but headings and percentage depend on that viewer's DOM. Implementation verifies a PDF bookmark and, if the body element is unavailable, shows the card without the table of contents and percentage.
