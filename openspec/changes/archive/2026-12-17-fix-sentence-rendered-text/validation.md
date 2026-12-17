# Validation

## Requested outcome

Holding Option and clicking a sentence on `paulgraham.com/simply.html` selects the whole sentence. **Verified** in the running local Web reader for the re-parsed form of the page; the stored-snapshot form from the report (`<span>` with `<br>`) is covered by unit tests only, because the local environment re-parses the page into `<p>` paragraphs.

## Running environment

Local API (`pnpm api -- dev`) and Web (`pnpm web -- dev`, client API pointed at the local API) with a local test account `sentence-fix@internal.invalid`. The page was saved through the local API; parsing, storage, rendering, and the selection code were real. Headless Chrome at 1,280 px held Alt and clicked inside each sentence:

| Click inside | Selected |
|---|---|
| "easier something" | "That kind of writing is easier to read, … will engage with it." |
| "energy they" | "The less energy they expend … left for your ideas." |
| "March 2021" | "March 2021" |
| "ordinary words" | "I try to write using ordinary words and simple sentences." |

Before the revision to paragraph-only boundaries, the first two clicks stopped at the visible line breaks of the `pre-line` paragraph.

Not exercised: light/dark/e-ink themes and narrow widths, because the change affects no styling; Chat sentence context in the running app (covered by unit tests through the same function).

## Automated checks

- `pnpm exec vitest run tests/unit/components/Article/Selection/` in `apps/web`: 103 tests passed. With the original implementation restored, the new rendered-text tests fail.
- `pnpm exec eslint` on the two changed files passed.
- `openspec validate --all --strict` passed.

## Acceptance

The change requester accepted the fix hands-on on December 17, 2026 in the local environment above. During acceptance they reported that stroking text inside a `pre-line` paragraph changes its layout; diagnosis showed a pre-existing style interaction unrelated to this change, tracked in issue #868. No adjustment to this change was requested.

## Local review

- **Bugs:** Reviewed whitespace collapsing, break merging, element boundary points, and the mapping back to DOM ranges against the unit and browser results.
- **Security:** The change adds no data path, dependency, network call, or permission.
- **Compliance:** The implementation matches this change's proposal and delta spec.
