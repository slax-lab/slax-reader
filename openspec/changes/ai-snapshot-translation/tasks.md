## 1. Implementation

- [x] 1.1 Add source mapping, rich-text validation, streaming, retries, and complete-result persistence.
- [x] 1.2 Add the eligible owner Web reader control and preserve comment jumps and reading position.
- [x] 1.3 Add the three-mode reader control and paragraph bilingual display. Reuse the existing stream, translation cache, and original annotation tree.
- [x] 1.4 Add Copy and Chat to both translated layouts with exact selected text and line breaks.
- [x] 1.5 Move the compact translation entry to the header, add the non-Pro entry, and open bilingual at the first readable batch.
- [x] 1.6 Show existing highlights on the bilingual source line and keep comment jumps in bilingual when the existing mark maps.

## 2. Verification

- [x] 2.1 Exercise the API and Web reader. Record verification evidence.
- [x] 2.2 Complete the DeepSeek Flash change review and Claude Opus 5.5 edge-case review.
- [x] 2.3 Verify both translated layouts at 320 px and 375 px, from first batch through completion. Check rich text, assets, mode switches without another translation request, and comment jumps and resume. Record human acceptance for both layouts before opening a pull request.
- [x] 2.4 Exercise cross-paragraph Copy and Chat at narrow widths and regress Original highlight and comment behavior. Record the results.
- [x] 2.5 Exercise the final header and bilingual comment flow on the running Web reader and record the results.

## 3. Review follow-up

- [x] 3.1 Fix stream lifetime, intentionally omitted prose reporting, and language handling.
- [x] 3.2 Fix translated reading progress, outline targets, article formatting, and retry state.
- [x] 3.3 Verify rendering, permanent deletion, bounded retry, and cache behavior, and record the results.

## 4. Second review follow-up

- [x] 4.1 Remove the fresh-run allowance and keep overlap protection and bounded retries.
- 4.2 Superseded by viewport translation. Extract a nested parent's eligible direct text as separate browser units and persist only validated results for those units.
- [x] 4.3 Save the exact original paragraph before teardown and restore it after reopening.
- [x] 4.4 Exercise single permanent deletion during a translation write and prepare the running acceptance preview.

## 5. Third review follow-up

- 5.1 Superseded by viewport translation. Cache each validated unit by its fingerprint. Unseen, skipped, unsupported, and failed units have no result entry.
- [x] 5.2 Share scroll completion across modes and cancel pending reader restoration on mode switches.
- [x] 5.3 Provide the existing Workerd test container with a translation orchestrator stub.
- [x] 5.4 Run the regressions and prepare the local acceptance preview.

## 6. Resume incomplete translations

- [x] 6.1 Persist validated progress and reuse it when retrying the same snapshot and target language.
- [x] 6.2 Verify existing complete entries, deadline checkpointing, and changed extraction with a running translation endpoint.

## 7. Keep same-language paragraphs in the original

- [x] 7.1 Detect confidently same-language prose before model batching while preserving cache reuse, coverage, and bounded retries.
- [x] 7.2 Report an all-same-language result in the existing reader control and retain existing display behavior on mixed snapshots.
- [x] 7.3 Run the targeted regressions, exercise the local translation and reader flows, record evidence, and prepare the acceptance preview and reviews.

## 8. Viewport translation

- [x] 8.1 Update the shared batch contract and implement browser-provided input, server validation, bounded retries and atomic paragraph cache merging.
- [x] 8.2 Move same-language detection to the asynchronous browser worker and implement viewport scheduling, language selection and inline status.
- [x] 8.3 Retain bilingual source annotation and comment behavior, exact Copy and Chat selection, and reading position.
- [x] 8.4 Run focused API and Web checks and record the running acceptance preview and validation evidence.

## 9. Viewport review follow-up

- [x] 9.1 Preserve the source paragraph when changing languages and reuse each language’s in-flight request.
- [x] 9.2 Bound automatic busy rechecks and retain manual retry.
- [x] 9.3 Run the viewport, annotation, reading position, and concurrent cache regressions and prepare the local acceptance preview.
- [x] 9.4 Keep same-language feedback and loading indicators scoped to the current viewport and verify the existing busy budget across scrolling.

## 10. Release hardening

- [x] 10.1 Clean translation rows on permanent database deletes and verify mixed-version single, bulk, and account deletion.
- [x] 10.2 Preserve linked source content on supported browsers, isolate oversized marker units, and bind comment excerpts to the target mark.
- [x] 10.3 Enforce the byte ceiling at the HTTP boundary and isolate the translation provider credential.
- [x] 10.4 Run regressions and record the local acceptance preview.


## 11. Image presentation parity

- [x] Reuse original image presentation in the bilingual view.
- [x] Verify narrow and desktop layouts, image comments, and other rendering differences.


## 12. Review fixes

- [x] Preserve clean inline code and explain snapshots without eligible prose.
- [x] Distinguish cache capacity skips and write errors in logs.
- [x] Run the regression suites and prepare the acceptance preview.

## 13. Source presentation and reading continuity

- [x] Align with the current Web reader line-break rules and reuse disclosure and iframe processors.
- [x] Map source selections in mixed text and image paragraphs and preserve reading progress across media.
- [x] Run API and Web regressions and record the running acceptance preview.

## 14. Bilingual navigation and code annotations

- [x] Align with dev's shared page progress and make the article info card follow the visible reader.
- [x] Retain source code-block annotations and preserve the position within a tall image across mode or language changes.
- [x] Run the API and Web regressions and record the local acceptance preview.

## 15. Final review follow-up

- [x] Reuse the existing subscription-only read and compare query counts for generated and cached batches.
- [x] Read the paragraph anchor from local JSON without a PowerSync schema change and verify old reading positions.
- [x] Check for unmarked foreign phrases inside English sentences and verify that ordinary English still skips translation.
- [x] Remove the unpublished cache methods while retaining the viewport cache format and stored rows.
- [x] Review the diff, run API and Web regressions, record the results, and prepare the running acceptance preview.

## 16. Inline video fallback and fragment anchors

- [x] Preserve translation and comment mapping around structured video fallback and keep a split inline wrapper's anchor at its first fragment.
- [x] Run the Web regressions and record comment jumps and same-page links in the local acceptance preview at narrow and desktop widths.
- [x] Exclude video fallback from code, table and image annotation matching. Run the three regressions and check comment visibility and jumps in bilingual mode at narrow and desktop widths.
- [x] Verify encoded same-page links and map a selection across a video within one code block or table cell when the original text matches exactly.
- [x] Repair confirmed findings from both independent reviews, including legacy and selector-sensitive fragments, native fallback images, linked nested content, and outline headings around video.

## 17. Bilingual source presentation parity

- [x] Reuse the reader's missing presentation processors in the bilingual view and remove the unused whole-body R2 read helper.
- [x] Check styled fixtures and carousel mode switches while retaining existing translation and annotation behavior.

## 18. Prose around standalone images

- [x] Translate visible source runs around standalone images while preserving source layout, paragraph anchors and annotation behavior.
- [x] Verify mixed-image snapshots, image and text annotations, and existing video and inline-image controls. Record both review passes and running-reader verification.

- [x] Keep the breaks separating text from an image out of the translation and retain authored line breaks within prose.
- [x] Restore the position within a visible image on mode and language switches. Verify both reported regressions and record the quick review.
- [x] Record the model boundary review outcome and the requester-approved independent Codex review for the spacing and image-anchor fixes.

## 19. Oversized paragraphs with authored blank lines

- [x] Split oversized ordinary source paragraphs at authored blank lines while retaining the original annotation paragraph, viewport limits and unaffected units.
- [x] Verify paragraph-level requests, source comment jumps and mode-switch position in a running preview at narrow and desktop widths.

## 20. Source-specific Simplified Chinese phrasing

- [x] 20.1 Reuse the browser detector and scheduler to route English and Japanese paragraphs without changing the existing general translation path.
- [x] 20.2 Apply the accepted single-pass prompts and isolate their cached paragraphs from general-prompt results without changing the cache format or storage schema.
- [x] 20.3 Run API and Web regressions and record a running reader preview with the two English snapshots and the Japanese guide.
- [x] 20.4 Record requester acceptance of the integrated preview before opening the task pull request.
