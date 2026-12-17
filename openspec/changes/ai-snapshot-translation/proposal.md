# Proposal

## Why

Pro readers need to read saved snapshots in their account's AI response language while keeping their original notes and reading position.

## What Changes

- Offer on-demand translation on eligible private Web bookmark details, including personal forks. Start in Original and open Paragraph bilingual when the first requested batch is readable. Offer all three modes from an icon to the left of Share.
- Show the same compact icon to eligible non-Pro owners and open the existing subscription flow on activation.
- Use AI translation as the feature name and Translate article for the header action. Describe the Pro benefit as translating saved articles with AI.
- Translate validated paragraph batches with DeepSeek Flash, publish usable batches as they arrive, and retry only failed batches in up to two follow-up rounds.
- Cache complete translations by owned bookmark, language, body version, and format. Preserve images, block code, unsupported structures, and original annotation anchors.
- Let readers copy selected text or quote it in Chat from either translated layout, preserving the selected text and line breaks across paragraphs.
- Display existing highlights on the source line in Paragraph bilingual and keep the reader in that mode when a comment has a matching visible highlight.
- Keep YouTube, podcasts, PDF, and visitor views on their existing paths.

## Capabilities

### New Capabilities

- `ai-snapshot-translation`: On-demand translation of an owned ordinary HTML snapshot.

## Impact

Web bookmark details, the AI Worker, and a PostgreSQL migration.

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
