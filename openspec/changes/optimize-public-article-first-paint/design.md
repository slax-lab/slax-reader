# Design

## Context

The article body is available in the SSR response. The shared article component imports KaTeX CSS at module scope, so the browser receives it even for articles with no formulas. The built stylesheet also contains normal article UI rules. The browser experiment removes only the KaTeX rules and keeps the original SSR, scripts and non-math rules in both variants.

## Goals

- Establish whether the isolated stylesheet change advances the same LCP element on the short text, high-traffic text and podcast controls under comparable mobile conditions.
- Preserve the existing first paint of SSR formulas and the client-side navigation path.

## Decisions

1. Pair warm-origin, cold-browser replays of fixed public responses with and without the KaTeX rules. Alternate order, hold viewport, network and CPU settings fixed, and record the final element, FCP, LCP and document response start. Treat gains within run-to-run variation as inconclusive.
2. If the experiment supports implementation, detect formula markup from the article HTML and conditionally register the stylesheet in the shared server renderer. Use a Vite-emitted CSS asset so font references stay versioned with the build. SSR must emit the link for formulas and the client data loaders must check new article bodies before returning them. Turn off Nuxt’s automatic preload hint for this stylesheet and use its client-manifest filename for SSR because the independent server build emits a different filename.
3. Verify ordinary articles and articles with formulas in a running build. Exercise first paint, back-to-back client navigation, and the existing saved-text offline path for a previously viewed formula article. Confirm the math asset is usable and that styles used by neighboring UI stay available.

4. On client navigation, wait for a shared document stylesheet before publishing formula content. Keep it loaded across navigation. An outline update supersedes an older pending update. Chat can continue streaming while native MathML is displayed. If a request fails or stalls for one second, let reading proceed with native math. A late response can still take over. Never hide HTML-only formulas that lack a MathML alternative.
5. Exclude formula spacing spans and white-space rules from article cleanup. The previous generic overrides stacked superscripts and operators even after the font had loaded. Keep the existing DOM, copy, accessibility tree and controls.

## Risks and trade-offs

- A smaller stylesheet can finish earlier without advancing the last LCP candidate. Compare element identity and paint timing before attributing any gain.
- Moving a global stylesheet changes asset ordering and the set of cached resources. Check actual computed math styles, font requests and offline rendering in addition to presence of the link.
