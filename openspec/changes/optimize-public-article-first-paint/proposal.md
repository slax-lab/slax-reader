# Optimize public article first paint

## Why

Production public articles reached 66.7% Good LCP across 660 observations from December 7 to 14, 2026. Two text-like article groups had a 1.07–1.25 second P75 element render delay, and the shared article stylesheet includes KaTeX rules for articles whose saved markup has no formulas.

## What Changes

- Validate one isolated stylesheet change against repeated mobile Chrome runs before shipping it.
- When the experiment shows a repeatable benefit, load KaTeX styles with article content that uses them and make them available at the first paint of server-rendered formulas.
- Address the December 16 review findings by preventing duplicate formula frames during client navigation and panel rendering. Preserve KaTeX spacing and keep native math readable during a stylesheet failure.
- Preserve the article's full content, existing styles, links, highlights, media behavior and authorization.
- Track image proxy timing and document first-byte timing in independent investigations.

## Capabilities

### New Capabilities

### Modified Capabilities

- `public-article-delivery` adds the first-render behavior for saved formulas and ordinary articles.

## Impact

The Web article renderer and its build-time stylesheet delivery are affected. The change requester approved the isolated KaTeX experiment and conditional implementation in the December 16, 2026 conversation.
