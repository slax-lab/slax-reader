# Design

## Context

The Extension mounts its AI summary panel in a shadow root on the current tab. The mind-map component uses Markmap to transform the summary Markdown and render the resulting tree. The browser build of Markmap's default plugins fetches Highlight.js and KaTeX when their browser globals are absent. Both production ZIPs inspected during diagnosis contained the CDN paths and the script insertion code.

## Goals / Non-Goals

**Goals**

- Keep rendering inside the Extension's existing Markdown-to-mind-map flow.
- Make formula rendering and highlighting synchronous with local dependencies and supply their styles inside the Extension panel.

**Scope limits**

- This change covers the Extension renderer and the bundled PDF metadata parser. The API, Web renderer, and release channel rules are outside its scope.

## Decisions

- Use Markmap's plugin-free transformer entry point with explicit local Markdown hooks. Reuse the Extension's existing Highlight.js and Markdown KaTeX dependencies where their parser contracts match. Keep the existing link renderer and Markmap visualization. The default browser plugins were ruled out because configuring browser globals would still ship the CDN branches.
- Import KaTeX CSS through the Extension build and package the fonts that CSS references. Reuse the Extension's highlight palette. Verify computed styles and font loads in the actual shadow root because content-script stylesheet and asset URLs resolve in the host page.
- In the Extension build, remove the external worker initializer, CDN wrapper, and optional remote WASM loading routes from the pinned serverless PDF.js module. Keep the embedded worker handler used by the existing PDF metadata flow. Fail the build if the pinned module no longer matches the transformation.
- Exercise a local PDF with an embedded title distinct from its filename. Observe the title in the installed Extension, verify that the upload sends the exact bytes and original basename, and confirm the saved state. The existing PDF save specification governs the user-visible behavior.
- Audit the production ZIP's JavaScript, HTML, manifest and related assets for remote executable loading. Inspect the meaning of network endpoints found by the scan. Run a Chromium fixture with an AI summary containing formulas and code and monitor script, CSS and font requests.

## Risks / Trade-offs

- Font asset paths may work in the development server and fail in an installed Extension. Check local font resolution from the packaged shadow root with external requests blocked.
- Markmap's parser hook behavior can differ from the standard Markdown renderer. Exercise inline and display math, a known-language fence, an unknown-language fence, and the existing link and map interactions through the production bundle.
- Bundled font files increase the ZIP size. Record the before and after sizes and check that the assets are available from the installed archive.
