# Verification

- Web: after `pnpm exec nuxt prepare` generated the missing TypeScript configuration, `pnpm exec vitest run tests/unit/components/SnapshotCommentPermissions.spec.ts` passed 5/5. The suite checks permissions and submission, not layout. Nuxt reported missing local configuration and autofocus warnings.
- `openspec validate --all --strict`: 216 passed, 0 failed.

## Browser check

Built the Web snapshot composer, list and card with Vite and the real theme tokens. A local fixture supplied user, translation, selection and storage adapters. Playwright in Chrome compared the card at bd78b9ee8 with the edited card: the same text changed from one line (23 px) to four lines (92 px), including one empty line and an indented final line, matching the reply without extra lines.

Both unquoted and quoted panel fixtures passed at 1440, 768 and 320 px in light, dark and e-ink (18 combinations). At 320 px, two Shift+Enter presses, indentation and Enter submission preserved the exact text immediately and after local reload. A long sentence wrapped without horizontal overflow and retained the next manual break in the quoted view.

Requested outcome: preserve entered line breaks when viewing a posted comment. Partially verified: these are component checks, not authenticated bookmark or shared route tests. The isolated build has no configured backend; production persistence and the original report's data were not tested.

## Human acceptance

On 2026-12-23 the change requester confirmed hands-on acceptance of the interactive local comment preview. No further adjustments were requested.
