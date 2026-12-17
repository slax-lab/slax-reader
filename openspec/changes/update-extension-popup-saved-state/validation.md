# Validation

## Commands

- `pnpm --filter @apps/slax-reader-extensions compile` passed.
- `pnpm --filter @apps/slax-reader-extensions build` passed for Chrome MV3.
- `pnpm --filter @apps/slax-reader-extensions test` passed: 33 files, 178 tests.
- `pnpm exec eslint src/entrypoints/popup/ActionPopup.vue src/entrypoints/popup/NotificationText.vue` passed.
- `pnpm exec openspec validate update-extension-popup-saved-state --type change --strict` passed.

## Running environment

The built MV3 `popup.html` was served locally and opened in Chrome through Playwright at a 360 CSS pixel viewport with the Extension `browser` APIs mocked by a local fixture. The fixture supplied the current tab title, account key, bookmark states (`saved`, `readable`, `current-reader`, `unsaved`) and a subscription reminder snapshot.

## Exercised and recorded

- Saved but not processed: the disabled primary button measures 302 by 40 at (28, 101), uses `#99999914` with the label centered at (158, 111), and renders no icon, divider, Open snapshot label or chevron.
- Readable: the enabled primary button keeps the muted surface and renders Already saved at (119.5, 111), a 1 by 12 divider at (171.5, 115), Open snapshot at (182.5, 111), and a 3.5 by 6 gray chevron at (246.5, 118). Clicking it sends `open-bookmark`.
- Current reader: the disabled primary area renders only Already saved in the muted style.
- Reminder row: at 360 CSS pixels the dot is at (68.7, 228), subject at (82.7, 222) in `#4d4d4d`, status at (235.45, 222) in `#b45837`, and chevron at (287.78, 228) in `#e4b894`. Long subjects keep a middle ellipsis and retain the status; the accessible full text remains present. The row does not overflow the 360 pixel popup.
- Empty reminders still collapse the popup height to 214 CSS pixels. The unsaved dark button remains unchanged. English readable state renders the full Already saved, divider and Open snapshot row within 360 pixels.

## Not verified

- The real browser toolbar extension with production PowerSync and API data was not exercised in this session; the popup was rendered from the built extension page with mocked browser APIs. The change requester asked to review the implementation and open this pull request with the per-state screenshots on 2026-12-17; no further adjustments were requested.

## Version decision

Pending: `apps/extension/package.json` remains 1.17.9; no increment decision was provided before opening the pull request.
