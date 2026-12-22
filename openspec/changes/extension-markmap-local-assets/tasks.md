# Tasks

## 1. Bundle the mind-map renderer

- [x] 1.1 Replace Markmap's network-loading browser plugins with local math and code hooks. Add regression coverage for formulas, fenced code, and existing anchor markup.
- [x] 1.2 Include KaTeX styles and fonts and reuse Extension highlighting styles. Confirm that development vendor builds and production builds resolve the renderer and its assets.

## 2. Keep PDF title parsing local

- [x] 2.1 Remove the unused external worker initialization and CDN wrapper from Extension builds while keeping the embedded PDF parser. Confirm the generated PDF.js module omits both code paths.
- [x] 2.2 Exercise the installed Extension with a titled local PDF. Confirm the embedded title during upload, the unchanged basename and file bytes, and the confirmed save result.
- [x] 2.3 Remove the unused ICC decoder WASM loader and the WASM URL and binary fetch routes. Repeat the titled PDF save in the rebuilt Chrome ZIP.

## 3. Verify the release ZIP

- [x] 3.1 Run the Extension checks and build the production Chrome ZIP with the release tooling. Inspect packaged HTML, JavaScript, manifest, and assets for remotely hosted executable code and confirm the known Markmap and PDF.js remote code paths are gone in version 1.17.12.
- [x] 3.2 Install the unpacked production ZIP in Chromium and exercise the AI summary mind map on a test page with renderer CDN access blocked. Check formula fonts, code colors, links and map controls in the running Extension. Record browser evidence, ZIP size, network observations, and any limitations in validation.md.
- [x] 3.3 Prepare the running Extension for the change requester to exercise and record their hands-on acceptance before opening a pull request.
