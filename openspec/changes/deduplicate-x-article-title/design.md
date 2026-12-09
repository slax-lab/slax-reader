# Design

## Context

The local FxEmbed replay for status `2125852583998742662` returned the article title as `og:title` and one lead `h1` inside `article`. The locally persisted Slax snapshot contained that heading as an `h2`. The reader then displayed both its own `h1` from bookmark metadata and the saved `h2`. The author byline, cover and last authored paragraph survived capture.

## Goals / Non-Goals

Normalize the current FxEmbed article representation at the Slax capture boundary. Scope the change to the provider's title heading. The legacy FxEmbed thread format, structured API fallback, ordinary posts and previously stored snapshots are outside this change.

## Decisions

- In the FxEmbed article capture path, use the resolved bookmark title to identify the leading provider `h1` before reader HTML construction. Require a nonempty, case-sensitive text match with whitespace normalization. Preserve headings in any later position and headings with different text.
- Remove the duplicated heading from the body while retaining the title as bookmark metadata. Keep the existing handling for legacy captures with a synthesized title. Apply the check only when the supplied document qualifies as a complete X Article.
- The reader header is already the correct destination for the bookmark title. The standalone FxEmbed Instant View uses its own heading, and capture normalization benefits all Slax readers that consume the snapshot.

## Risks / Trade-offs

- A metadata-only response must keep the existing fallback behavior. Include coverage for empty or incomplete captures and test preservation of body text, cover and headings.
- The change applies on capture. Existing snapshots require a separate recapture or repair decision, particularly for bodies with annotations.
- Verify a new local save using the reported URL and publish screenshots of the top and the end of the real reader. If the unauthenticated X endpoint still returns 404, replay the real article data through the local FxEmbed build and record the upstream substitution.

## Migration Plan

The API capture path can ship through the normal task PR. No database migration is needed. The new delta is sequenced after the existing X Article deltas already merged into the base branch, including archive ordering.

## Desktop Saved state

Apply native disabled behavior to the desktop toolbar button when the viewer's copy is saved. Handle the successful state through the existing activation guard and remove the saved navigation action. Keep the toolbar's text, icon and visual footprint. The mobile header Saved state remains a programmatic focus target after the confirmation leaves. Remove the old tooltip markup, hover treatment, state and translations. Preserve the receipt marker, toast timing, dismissal and screen reader announcement. Exercise both a fresh save and an already-saved revisit.
