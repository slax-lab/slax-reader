# Proposal

## Why

Pro readers should be able to translate the part of a saved article they are reading, in a language they explicitly select, while retaining existing highlights, comments, and reading position.

## What Changes

- Offer Simplified Chinese and English on eligible owned Web snapshots. Order the choices by the browser's preferred language, with Chinese first for other preferences. Keep the compact entry next to Share, separate adjacent menu choices visually, and retain the existing non-Pro subscription flow.
- Display source paragraphs with their translations below. Let the reader turn translation off from the same control.
- Identify and encode visible source paragraphs in the browser. Load the existing ELD Extrasmall detector asynchronously in a browser worker. Skip confident matches and preserve eligibility for uncertain, mixed-language, and script-conversion cases.
- Send only visible, eligible paragraph batches to DeepSeek Flash. Show pending and failed state under the affected source paragraph. Retry failures in up to two follow-up attempts.
- Reuse the existing PostgreSQL cache and merge validated paragraphs without overwriting previously saved results. Keep PDF, YouTube, podcasts, and visitor views on their existing paths.
- Preserve the original annotation tree, projected source highlights, comment jumps, and Copy and Chat. Map annotation actions on the bilingual source back to the original.
- Preserve the source paragraph when changing languages, reuse pending requests when switching back, and recheck visible paragraphs a bounded number of times when another tab is translating. Keep translation feedback in sync with the visible source paragraphs.

## Capabilities

### New Capabilities

- `ai-snapshot-translation`: On-demand translation of an owned ordinary HTML snapshot.

## Impact

Web bookmark details, the AI Worker, the shared translation contract, and the existing PostgreSQL cache. This revision uses a distinct payload format within the existing table.

The requester approved the final review follow-up. Read only the subscription for translation eligibility, store the optional paragraph anchor in the existing local reading-state JSON, and check for unmarked foreign phrases inside English sentences. Remove the unpublished complete and progress cache code while retaining the viewport format and its existing data.

## Requirements discovery

The change requester exercised the clickable reader and retry demos during design. The change requester approved the initial translation implementation in conversation on 2026-12-11. During the local preview they clarified that the first release includes both translation-only and paragraph bilingual reading. On 2026-12-11, the change requester approved implementation after choosing the revised interactive preview with both translated layouts. The preview covered first-batch entry, layout switching, and comment jump and resume at 320 px and 375 px. The revised scope retains the explicit return to the original, ordinary HTML eligibility, and DeepSeek Flash. Hands-on acceptance of the implemented UI follows DESIGN.md §10.2.

After reviewing the implemented reader, the requester asked for standard article styling for bilingual source paragraphs and a redesigned translation toolbar. The requester then reviewed the desktop reader and asked for a compact control sized to its buttons. The updated preview reflects that feedback.

On 2026-12-15, the requester approved implementing the previewed Copy and Chat actions in both translated modes. The preview exercised cross-paragraph Chinese selections and mixed source and translated text at approximately 320 px and 375 px in Chrome mobile emulation. It compared the browser selection, clipboard, and Chat draft, including line breaks. The approved menu contains only Copy and Chat, and the original reader keeps its existing highlight and comment actions.

On 2026-12-15, the requester accepted the implemented Copy and Chat flow, then approved bringing the previewed header placement, desktop hover and mobile tap, first-batch bilingual entry, and in-place bilingual comment jumps into the shipped reader. For non-Pro owners, the requester specified an icon-only trigger with the same vertical alignment and size as Share and More. The subscription explanation belongs in the activation flow.

After reviewing the revised header, the requester asked for a warm accent on the non-Pro translation icon, the Pro name on the paid card, and an explicit AI translation benefit in the existing subscription dialog.

The requester approved the PR #838 review fixes in conversation. The reader will preserve the existing modes, annotations, and selection actions while fixing progress, outline navigation, source formatting, and language changes during retry. The API will distinguish unsupported prose from complete results, bound stream cleanup to the run lifetime, and verify the existing PostgreSQL deletion paths.

After the second review, the requester approved withdrawing the ten-run account allowance, correcting nested prose coverage and exact paragraph restore, and verifying concurrent translation writes with single permanent deletion. They requested a local acceptance preview before updating PR #838.

After the third review, the requester approved checking prose coverage across the snapshot, using scroll progress for Continue reading, cancelling pending position corrections when translation mode changes, and fixing the Workerd test fixture. The existing partial-result cache policy and account access limits remain as approved. The requester asked to exercise the follow-up locally before updating PR #838.

After the media fallback review, the requester approved correcting coverage for browser fallback content and requested local verification and a preview before updating PR #838. The partial-result cache policy and account access limits remain unchanged for this follow-up.

The requester then approved persisting validated partial progress and continuing it on a later explicit translation request. Incomplete snapshots are reconciled against the current extraction rules, and existing complete-cache entries remain readable. Claude Opus 5.5 reviewed the design before implementation.

On 2026-12-17, the requester tried the local continuation preview, accepted the result, and authorized updating PR #838.

The requester approved the Extrasmall language detection follow-up on 2026-12-17 after reviewing the Worker benchmark for English mixed with Spanish and French. The service keeps confidently same-language text in the original, retains uncertain and mixed blocks for translation, and preserves the existing partial cache and retry behavior. The requester asked to exercise the implementation and prepare a local preview before any push. On 2026-12-17, the requester accepted the running preview and authorized updating PR #838.

## Viewport translation approval

On 2026-12-17, the change requester accepted the standalone viewport-translation preview in conversation. The prototype used a long mixed-language article with nested formatting inside links and existing comments. The demonstrated scope was choosing either target language, loading only visible paragraphs, revisiting paragraphs from the in-page and service caches, editing a source mark while a translation was pending, and jumping from a comment without leaving bilingual reading. The preview was exercised in Chrome at 320 px, 390 px, 768 px and desktop. After prototype review, the requester asked to prioritize the browser's preferred Chinese or English in the language menu, accepted that adjustment, and authorized the worktree implementation and local verification preview. The revised scope replaces the earlier three-mode, whole-article interaction described in the historical approvals above. Implemented UI acceptance is recorded separately.

On 2026-12-18, the requester approved the release hardening follow-up for mixed-version deletion, link compatibility, comment excerpts, marker limits, and bounded request bodies. Snapshot translation uses a dedicated DeepSeek credential so its provider quota can be managed independently. The requester authorized local verification and an acceptance preview before updating PR #838.


On 2026-12-18, the requester approved a follow-up for the bookmark deletion predicates, trigger permissions and original-reader image comments. The requester asked for isolated PostgreSQL verification and a fresh local preview before any code update to PR #838. Import failure cleanup was requested as a separate repair.


The requester approved restoring original image sizing and layout in the bilingual reader, preserving image comments, and checking for other display differences. The same local preview will be used for acceptance.

The requester asked for horizontal breathing room on each side of the selection menu dividers, matching the menu’s existing horizontal inset.

The requester then reported that existing image comment marks disappeared on entering bilingual mode. The fix retains those marks and routes clicks and comment jumps to their existing image annotation.

The requester approved fixing residual inline-code comment marks, explaining when a snapshot has no eligible paragraphs, and logging cache capacity and write errors while keeping generated translations readable.

The requester approved the follow-up to align with the current Web reader line-break rules, restore source annotations on mixed text and image paragraphs, preserve reading position around media, and match the original treatment of disclosure blocks and embedded frames. They requested API and Web regression runs, updated evidence, and a local acceptance preview before updating PR #838.

The requester approved aligning with the latest Web reader changes and fixing the bilingual table of contents, source code-block annotations, and viewport position when switching translation around tall images. Translation cache behavior stays outside this follow-up. The requester asked for API and Web regression runs and a local acceptance preview before updating PR #838.

The requester approved treating structured video fallback as outside the surrounding prose and retaining a split inline wrapper's anchor at its first fragment. They requested regression coverage for comments and same-page links, a Web regression run, and a narrow and desktop acceptance preview before updating PR #838.

The requester approved excluding video fallback from code, table and image annotation matching. They requested three regression cases, narrow and desktop verification of comment visibility and jumps in bilingual mode, and a follow-up review.

The requester delegated the decision to address the follow-up review findings. This revision covers encoded same-page fragments and safely mapping text selected across a video inside one code block or table cell. The requester also asked for independent GPT-6.3 Astra and Claude Opus 5.5 reviews, with confirmed issues repaired. Those reviews covered additional anchor forms, native fallback images during annotation creation, linked media with visible nested content, and headings in the article outline.

## Prose around standalone images

The change requester approved translating prose on either side of standalone images after reporting missing Chinese-to-English translations in a WeChat snapshot. The snapshot places multiple lines and images inside single paragraphs. The requester accepted regeneration on reopening the affected article and approved implementation after a boundary review. Keep this repair in the Web reader and reuse the existing viewport, translation and cache flow.

## Oversized paragraphs with authored blank lines

On 2026-12-25, the change requester approved fixing the reported blank-line snapshot after the design and Claude Opus 5.5 review. Preserve the existing bilingual interaction and prepare a local preview before requesting acceptance.

## Source-specific Simplified Chinese phrasing

On 2026-12-25 the change requester accepted a local DeepSeek Flash comparison of two English snapshots and a Japanese game guide and approved integrating the revised prompts. Use the English one-pass instructions for long subjects, natural phrasing, exact scope, and degree words. Use the accepted Japanese one-pass instructions for topic changes, stance, hesitation, and surprise. Retain the existing prompt for other sources and for English output. The integrated reader preview will be reviewed separately before its task pull request.
