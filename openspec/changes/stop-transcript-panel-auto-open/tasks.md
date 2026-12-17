# Tasks

## 1. Panel choice

- [x] 1.1 Add a pure initial-panel choice under `apps/web/app/utils/` that returns Comments, AI, or none from highlights, ownership, active subscription, and outline, with no YouTube input; verify with a new unit test covering each spec scenario of "Choose the initial panel by content", including an annotated YouTube bookmark and a visitor YouTube bookmark with cues but no notes or outline
- [x] 1.2 Replace the inline order in `decideInitialPanel` in `apps/web/app/pages/b/[id].vue` with the new choice, keeping the existing gating and timing unchanged; verify with `pnpm --filter @apps/slax-reader-dweb exec vitest run` for the new test and `tests/unit/composables/useSidePanelPreference.spec.ts`, plus the Web type check

## 2. Verification

- [x] 2.1 In a running Web environment at desktop width with no stored panel preference, open a YouTube bookmark with a highlight (Comments opens), one without notes as a subscribed owner (AI opens), and one without notes or outline as a visitor (no panel opens; the Transcript tab still opens on click); open an ordinary article with highlights to confirm Comments still opens; record the results in `validation.md`
- [x] 2.2 Run `openspec validate --all --strict` and verify it passes
- [x] 2.3 Obtain the change requester's hands-on acceptance of the desktop behavior before opening the pull request and record it in `validation.md`