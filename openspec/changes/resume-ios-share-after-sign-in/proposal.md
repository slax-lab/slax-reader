# Proposal

## Why

An unauthenticated or expired iOS share stops at an English error. After signing in, the user has to return to the source and repeat the share.

## What Changes

- Present a localized sign-in-required state in the iOS share panel with an explicit choice to keep the link for later.
- Explain local retention on the first panel and emphasize the action to open Slax Reader and sign in. Put the confirmation step on its own line.
- Use the Mobile brand green with white labels for primary Share actions. Use a distinct preview card for an available title from Safari or the sharing app, with the original URL as the fallback.
- When the user chooses to keep it, retain the validated URL and optional title locally and explain how to open Slax Reader and sign in.
- After sign-in, show one scrollable confirmation for the distinct pending Share links. Prefer titles, fall back to URLs, and save the confirmed links one at a time. Offer retry or discard for the failed links after the batch finishes.
- Preserve standalone sharing for signed-in users, including its existing timeout recovery.

## Capabilities

### Modified Capabilities

- `mobile-system-actions` gains an iOS Share intake for the existing authenticated link confirmation flow.

## Impact

- iOS Share collector and view controller, App Group handoff storage, Mobile native integration, and the existing save confirmation host.
- Apple limits which extension types can open URLs through `NSExtensionContext`. The proposed flow has the user open the application manually. [Apple API documentation](https://developer.apple.com/documentation/foundation/nsextensioncontext/open(_:completionhandler:))

## Requirements discovery

On December 1, 2026, the change requester accepted the demonstrated flow from the share panel through local retention, manual app opening, sign-in, and explicit save or discard. The interactive prototype used synthetic data, included expired-session and recoverable failure branches, and was exercised in Chinese and English with light and dark system appearance at 320, 768, and 1120 CSS pixels. These are prototype conditions. Native iPhone verification and post-implementation hands-on acceptance remain pending. The requester approved implementation after reviewing the native handoff and account binding, selected an iPhone 12 for debugging, and chose to retain Mobile 1.0.36 build 811.

In the first hands-on pass on December 1, 2026, the requester confirmed the core share handoff worked and asked for the extension's presentation to follow Mobile. The requester chose a separate title-first preview as part of that feedback. They also requested review of repeated and multiple shares after sign-in.

On December 1, 2026, the change requester reviewed the revised clickable demo and approved implementation after asking for white labels on green primary buttons. The demo starts with six retained shares and shows five distinct links, fills a missing title from a repeated share, uses the URL for an untitled page, scrolls the list above fixed actions, and saves links sequentially with visible progress. It covers all-success, partial failure and retry, discard, single-link and empty cases. The native panel preview covers title and URL fallback in system light and dark appearances. The app confirmation uses the existing light Mobile profile. The Chinese prototype was exercised at 320, 390, 768, and 1120 CSS pixels. The English implementation and hands-on acceptance of the installed build are separate verification steps.
