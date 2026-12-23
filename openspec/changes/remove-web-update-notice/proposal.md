# Proposal

## Why

The change requester (the human owner) approved removing the Web update notice in conversation on 2026-12-22 because it reappeared after refresh. Each release changes `sw_prod.js` because `@vite-pwa/nuxt` precaches `_nuxt/builds/latest.json` and `_nuxt/builds/meta/<id>.json`; when the new worker activates after refresh, `onNeedReload` reports the page's own build as available.

## What Changes

- Remove the top-right new-version and outdated-page prompts, their shared state, dismissal logic and translations from both Web layouts.
- Stop periodic and foreground build checks and stop reporting updates from worker activation, chunk errors and PowerSync initialization errors.
- Preserve PWA registration and installability. A deployment must neither prompt the reader nor reload their page, even on a subsequent successful navigation.
- Keep the existing failed-route-chunk navigation recovery exactly as it is. Add no refresh, reload or replacement behavior.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `web-update-notice`: retire polling, skew classification, prompting and dismissal requirements. Retain the protections for open pages and the failed-navigation recovery path.

## Impact

The change affects the Web layouts, Tips component, composable, Nuxt and PWA configuration, client plugins, version-skew helper, locales and related tests. Readers can still refresh manually. Service Worker precaching, the published Nuxt manifests and PowerSync's existing error handling remain available.
