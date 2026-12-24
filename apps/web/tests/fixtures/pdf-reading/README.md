# PDF reader component comparison

Run from the checkout root with Web dependencies and an installed Playwright browser.

```sh
SLAX_PLAYWRIGHT=/path/to/playwright-core/index.mjs \
node apps/web/tests/fixtures/pdf-reading/baseline.mjs
```

Use `SLAX_CHROME=1` for installed Chrome. Set `SLAX_BASELINE=origin/dev` to compare the
current viewer against the base branch. Set `SLAX_PAGES=500` for a distant jump or
`SLAX_BYTES=1048576` for an approximate size using an unreferenced PDF stream.
`SLAX_DEPS` optionally locates another checkout with installed dependencies.

The harness serves a generated two-column document and PDF.js through Playwright
route interception. It records render events, byte responses, end-state resource
counts, and selection results after forward, reverse and cross-column drags.
Both runs use native selection. The current viewer uses the new transfer module
and clips selection paint to text runs. The first two drags should agree on the left column text.

Fulfilled response lengths can exceed actual bytes consumed if a request is
cancelled. This is an isolated component exercise. It cannot establish production
transfer latency, layout fidelity across themes, authenticated access, persisted
notes, or human acceptance.
