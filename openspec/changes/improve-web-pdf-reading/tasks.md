# Tasks

## 1. Baselines and fixtures

- [x] 1.1 Freeze a labeled set of redistributable or generated PDFs and expected titles, selected text and page ranges. Check that it includes ambiguous and scanned examples as well as short, mixed, rotated, two-column and multiline cases.
- [ ] 1.2 Use a small-model test agent to exercise the unmodified reader in a running environment. Record file sizes, network profile, timing, bytes, browser versions, drag traces and limitations using the design protocol.

## 2. New PDF titles and layout metadata

- [x] 2.1 Implement candidate comparison and block-level heading detection. Run the metadata and full-text tests for misleading XMP, valid Info, IDs, true short titles, final short lines, headers and body-only pages.
- [x] 2.2 Integrate the new policy with new URL captures and uploads. Verify acknowledgement, delayed extraction, read-only opening of legacy records, explicit cached-save behavior, manual alias precedence and zero historical repair writes.
- [x] 2.3 Resolve eligible public paper identifiers with bounded requests. Test exact matches, mismatches, timeouts, local fallback and zero outbound recognition requests for uploads and ineligible sources.
- [x] 2.4 Collect optional bounded page dimensions during extraction. Test new, partial and older descriptors across authorized detail, title-only SSR and existing API consumers.

## 3. File delivery and visible page rendering

- [x] 3.1 Route the same-origin Web request through the internal authorized PDF read operation. Exercise GET, HEAD, full and suffix ranges, 416 responses, privacy headers, unauthorized access and revoked shares. Assert zero full metadata queries for file reads.
- [x] 3.2 Overlap runtime preparation with detail loading and choose the file transfer policy using matched small, large and irregular fixture benchmarks. Record request count, bytes and first visible paint for each candidate.
- [ ] 3.3 Keep status continuous across SSR, async component loading and rendering. Test delayed data, offscreen events, scan readiness, failure and retry on both bookmark and share surfaces.
- [ ] 3.4 Bound page views, text layers and canvases. Test 500-page jumps and near-limit files, mixed dimensions, zoom, fit and notes panel changes. Verify stable passage position and no blank replacement frames.

## 4. Desktop selection and notes

- [x] 4.1 Keep native mouse, keyboard and touch selection. Align the canvas and text layer, clip highlight bands and annotation rectangles to text runs, and compare forward and reverse drags in Chrome.
- [ ] 4.2 Check native selection paint with frame captures for pauses, direction changes, column edges, scrolling, blur and outside release across themes.
- [ ] 4.3 Route copy, highlights, comments and AI quotes through the same selected passage. Verify keyboard shortcuts, word selection, one release menu, mixed-language spacing and restore of old and new marks after reload.
- [ ] 4.4 Verify native keyboard and touch selection, accessible text, focus and HTML article behavior in the existing reader test suites and a running reader.

## 5. Integrated verification

- [x] 5.1 Regenerate affected API artifacts through the repository generators. Run the API layer architecture check, API and Web PDF suites, affected type checks and relevant contract and consumer checks. Record results and resolve regressions.
- [ ] 5.2 Use small-model agents to repeat the design benchmarks and browser exercises against the implemented worktree. Compare title accuracy, P50/P75 paint and selection readiness, bytes, live resources and frame sequences against the baseline.
- [ ] 5.3 Exercise the authenticated stack and shared visitor flow with new and old fixtures. Check title projections, denied reads after revocation, saved geometry and notes navigation. Report real Chrome, Firefox, Safari and device coverage separately from emulation.
- [ ] 5.4 Verify desktop, 768 px and 320 px layouts in light, dark and e-ink. Record observed results, omissions and any fixes in validation.md. Obtain and record human hands-on acceptance of the running UI before opening the pull request.
- [x] 5.5 Run strict OpenSpec validation for all specs and changes and the local review from REVIEW.md. Resolve important findings and record the final check results.
