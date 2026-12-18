# Tasks

## 1. Web reflow and font-size anchoring

- [x] 1.1 Add a `:has()`-free block-selection helper in `useReflowAnchor.ts`, use it from `captureProseAnchor`, and reuse it from the `BookmarkArticle.vue` font-size watcher. Run the related unit tests to confirm the non-media/media selection semantics and nested-element filtering.
- [x] 1.2 Add Web regression tests that reject any selector containing `:has()`, covering block selection and image block anchoring. Text anchoring, the font-size watcher and unmount cleanup are covered by the browser verification in 3.1. Run the corresponding Web unit tests.

## 2. Mobile embedded host

- [x] 2.1 Replace the `:has()` selector in the `apps/mobile/assets/embedded/js/react-native-host.js` appearance block selection with an equivalent JS filter. Regenerate `apps/mobile/src/reader/embedded.generated.ts` through the generator and confirm `generate-assets.mjs --check` passes.
- [x] 2.2 Add a Mobile appearance regression that verifies font-size changes still succeed and paragraph selection stays equivalent without `:has()` support.

## 3. Verification and review

- [x] 3.1 Reproduce and verify in real Chromium 109 with `CSSPseudoHas` disabled: scrolling text/image areas raises no errors, Web font-size changes succeed, and Mobile `setAppearance` succeeds on both platforms; use modern Chrome as a control. Run the applicable Web/Mobile automation plus lint/typecheck and record `validation.md`.
- [x] 3.2 Run a standards review of the final diff: an independent subagent quickly checks naming, architecture/layer responsibilities, call order and minimal scope; a Claude Opus 5.5 edge-case review follows; fix findings and rerun related tests. Claude Opus 5.5 could not complete due to HTTP 403 quota exhaustion, so an independent substitute model completed the edge review under explicit requester authorization; only documentation corrections remained and were applied.
