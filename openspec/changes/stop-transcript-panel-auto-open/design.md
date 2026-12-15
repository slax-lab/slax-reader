# Design

## Context

The choice is made inline in `decideInitialPanel` in `apps/web/app/pages/b/[id].vue`. The page computes the gating (narrow screen, local preference from `useSidePanelPreference`, width check, one decision per load) and then picks a panel in this order: YouTube → Transcript, highlights → Comments, owner with an active subscription → AI, outline → AI. No test covers the panel order today; only the preference composable has unit tests.

## Goals / Non-Goals

**Goals:**
- Remove the Transcript branch and make the panel order testable without mounting the page.

**Non-Goals:**
- Changing the gating, its timing, or the stored preference.
- Changing the Transcript panel itself, its tab, or the share page `/s/:id`.

## Decisions

- **Extract the content-based choice into a pure function** (for example `pickInitialPanel` under `apps/web/app/utils/`) taking `{ hasMarks, isOwner, isPro, hasOutline }` and returning `'comment' | 'ai' | null`. The page keeps the gating and assigns the result. Alternative: delete the branch in place. That leaves the order untested, and the page is too heavy to mount in a unit test for this check.
- **Drop the YouTube input entirely** instead of moving it to the end of the order. The requested behavior is that Transcript never auto-opens, and the cue-less case disappears with it.

## Risks / Trade-offs

- [A reader who relied on the transcript opening by itself now needs one click] → The tab stays where it is, and a hand-opened panel sets the stored preference to open, as it does today.
