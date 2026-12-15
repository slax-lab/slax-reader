# Design

## Context

`buildReaderMarks` passes the stored timestamp into both Reader renderers. The HTML bridge's shared mark manager constructs a JavaScript Date before posting comment data, whereas the PDF annotation runtime forwards the string to the native panel. In Asia/Shanghai the actual HTML bridge fixture serialized the unzoned input `2026-11-30T12:00:00` as `04:00:00.000Z` and the panel formatter displayed `12:00`. Both explicit-zone equivalents displayed `20:00`. The same behavior was reproduced with the iOS and Android document configurations in a synthetic DOM.

## Decisions

- Convert valid stored comment and reply timestamps to ISO 8601 with a UTC zone in the Mobile annotation mapping, where both renderers receive the same input. Reuse `parseSourceTimestamp` to retain support for the stored date forms and their explicit offsets. This gives the HTML bridge an unambiguous instant and preserves the PDF display.
- Keep `sourceDisplayTime` responsible for presentation. Correcting a timestamp after the bridge returns it would require guessing the lost source offset. Changing the shared markup manager would also affect its Web callers.
- Keep the existing handling for unsupported timestamps. The change requires neither a new epoch format nor a rewrite of persisted rows.
- Use the existing public nickname when available and compare the comment's stable Reader author ID to the authenticated user's stable Reader ID for the fallback. Localize the current-user and generic reader labels. Keep account details out of display labels.
- Look up the current row by comment ID when displaying an active reply. Profile hydration can refresh the row after the user has chosen its reply target.
- Apply the existing collection profile-visibility flag to the comment row and reply composer. Use a generic reply prompt when profiles are hidden, including when the composer already has a target.

## Risks / Trade-offs

The existing host tests exercise explicit UTC timestamps. Extended coverage adds unzoned UTC and explicit-offset rows in a non-UTC process, and a running Mobile fixture exercises the visible timestamp. No schema migration is required.
