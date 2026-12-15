# Tasks

A separate design document is intentionally omitted: the change adds one generated static file using the existing build asset tooling and Nitro hook.

## 1. Build output

- [x] 1.1 Add `writeBuildAssetNotFound` to `tooling/build-assets.mjs`, exclude `/_nuxt/404.html` from the index and valid asset paths, and call it from the existing Nitro `compiled` hook. Verify with a tooling unit test and `pnpm web -- build` (the page exists and the index does not list it).

## 2. Verification

- [x] 2.1 Run `pnpm test:preflight` and the build-dependent Pages tests with `SLAX_TEST_PAGES_BUILD=1`.
- [x] 2.2 Serve the production build with `wrangler pages dev` and check missing `/_nuxt/` files, existing assets, `builds/latest.json`, application routes and `/x/ext-bridge`; in Chrome, make a client navigation whose chunks are missing and confirm the destination reloads. Compare with the build without the page. Record results in `validation.md`.
