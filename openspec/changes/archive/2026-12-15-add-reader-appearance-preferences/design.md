# Design

## Context

Web renders saved and shared HTML articles through `BookmarkArticle.vue`, with a separate PDF branch. The saved/local-first and public routes own their reader actions. Mobile's `ReaderWebView.tsx` renders article HTML beside native reader controls and uses different scroll hosts on iOS and Android. The Mobile `PreferenceStore` already owns local preferences for the reader.

## Decisions

1. Add **Reading appearance** to the existing reader actions on Web and the HTML reader's More sheet on Mobile. Present two labeled single-selection groups and **Restore defaults**. Apply selections immediately. Reuse the Web menu and panel conventions for keyboard navigation and focus return, and Mobile conventions for native back and dismissal.
2. Store text size as `small`, `standard` or `large` and typeface as `original`, `serif` or `sans-serif`. Use the existing browser-local preference mechanism and Mobile `PreferenceStore` with the reader's existing preference scope. Resolve missing values to Standard and Original. Restore defaults by clearing only the two overrides.
3. Apply an ordered relative size scale to prose, preserving the hierarchy within the content. Standard leaves existing text sizes in effect. Original leaves existing fonts in effect. Resolve Serif and Sans serif to platform-owned font stacks with system fallbacks for Chinese and Latin text. Scope the styles to article prose and preserve link treatment, monospaced code, article chrome, and the current theme's colors.
4. On Web, reuse the normal prose root and forward the resolved settings to any application-owned isolated HTML prose renderer in scope. Apply browser preferences on the client so public server output retains default typography. Keep the rendered article DOM mounted and let artwork and third-party frames keep their own styling.
5. On Mobile, apply saved choices when an HTML document first opens and use the existing document-scoped command path for updates to the mounted document. Keep the document identity, processing pipeline and cached HTML stable. Record the visible paragraph and its relative offset before a typography change and restore it after layout settles using the actual scroll host. Use the same principle on Web and keep this adjustment independent of initial navigation restore. Keep stored annotation paths and article text intact.

## Trade-offs

The same option labels describe equivalent choices on all clients. Typeface rendering can vary with installed fonts, especially for Chinese text. Verify mixed Chinese and Latin prose on both native platforms and ensure that the options are visibly distinguishable where relevant fonts are available.

## Migration

Existing articles and preferences require no migration. Default settings continue to use the current renderer styles. Settings stay within the current browser or device and are excluded from shared article data.
