# Validation

## Commands

- `pnpm --filter @apps/slax-reader-extensions compile` passed.
- `pnpm --filter @apps/slax-reader-extensions build` passed for Chrome MV3.
- `pnpm --filter @apps/slax-reader-extensions test` passed: 33 files, 178 tests.
- `pnpm exec eslint src/entrypoints/popup/ActionPopup.vue src/entrypoints/popup/NotificationText.vue` passed.
- `pnpm exec openspec validate update-extension-popup-saved-state --type change --strict` passed. The PDF requirement MODIFIED delta is intentionally ordered to apply after `unify-extension-pdf-popup` is archived.

## Running environment

The built MV3 `popup.html` was served locally and opened in Chrome through Playwright at a 360 CSS pixel viewport with the Extension `browser` APIs mocked by a local fixture. The fixture supplied the current tab title, account key, bookmark states (`saved`, `readable`, `current-reader`, `unsaved`) and a subscription reminder snapshot.

## Exercised and recorded

- Saved but not processed: the disabled primary button measures 302 by 40 at (28, 101), uses `#99999914` with the label centered at (158, 111), and renders no icon, divider, Open snapshot label or chevron.
- Readable (Simplified Chinese): the enabled primary button keeps the muted surface and renders 已收藏 at (119.5, 111), a 1 by 12 divider at (171.5, 115), 打开快照 at (182.5, 111), and a 3.5 by 6 gray chevron at (246.5, 118). Clicking it sends `open-bookmark`.
- Readable (English): Already saved renders at (74.11, 111), the divider at (174.73, 115), Open snapshot at (185.73, 111), and the chevron at (291.89, 118), all within the 302 by 40 button.
- Current reader: the disabled primary area renders only Already saved in the muted style.
- Reminder row: at 360 CSS pixels the dot is at (68.7, 228), subject at (82.7, 222) in `#4d4d4d`, status at (235.45, 222) in `#b45837`, and chevron at (287.78, 228) in `#e4b894`. Long subjects keep a middle ellipsis and retain the status; the accessible full text remains present. The row does not overflow the 360 pixel popup.
- Empty reminders still collapse the popup height to 214 CSS pixels. The unsaved dark button remains unchanged.
- PDF submitted (queued) regression check: with a PDF bookmark in `stage: queued`, the disabled primary content remains transparent with the accent `#b45837` label `链接已提交` at 14px/500 and the 16 by 16 completion icon at (132, 113); the label is at (156, 111). The 360 CSS pixel popup grows to 330 CSS pixels for the PDF guidance rows. This preserves the target branch styling after separating the queued state from the webpage saved state.

## Acceptance

- Pre-PR hands-on acceptance: Yaojunchang (requester) accepted the implemented Popup states on 2026-12-17 after reviewing them in the prepared environment and requested the left-top brand read `Slax Reader`; the build and attached after screenshots use `Slax Reader`, and no further adjustments were requested.

## Not verified

- The real browser toolbar extension with production PowerSync and API data was not exercised in this session; the popup was rendered from the built extension page with mocked browser APIs.

## Version decision

Pending: `apps/extension/package.json` remains 1.17.9; no increment decision was provided before opening the pull request.
