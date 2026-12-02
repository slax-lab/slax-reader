# Fix follow-up reports from online feedback

## Why

The iOS paywall lists AI outline and other Pro benefits, then suggests that the entire list is coming to Mobile. This makes it unclear whether an iOS reader can use an outline after subscribing.

An Extension collection interrupted by sign-in loses the request for the original tab. A new account created from a Chinese Web share page can also start in English because registration ignores the active page language.

## What Changes

- **P0-2** Retain the most recent interrupted HTML page save in the Extension, and complete it once when sign-in makes the original tab eligible again.
- **P0-9** Replace the note below the existing benefits list with “💡 Interactive AI chat is available on the web and coming to mobile soon.”
- **P2-1** Use the supported Web flow's starting language when creating a new account, with a browser language fallback. Keep existing account preferences.

On December 2, 2026, the change requester reviewed and approved the exact iOS note in a rendered preview of the existing paywall. They also approved the outlined solutions for Extension collection and Web registration language to be delivered with the iOS note in one pull request.

## Non-goals

The change requester deferred P0-8 on December 2, 2026, pending a reproducible device case. Changes to PDF collection, the benefits list, search or support entitlements, Reader navigation, purchase display, or checkout flow are outside this change.

## Capabilities

### New Capabilities

- `extension-save-after-sign-in` defines how an interrupted HTML collection resumes.
- `ios-subscription-paywall-copy` defines the platform availability note on the iOS paywall.
- `web-new-account-language` defines the starting language of newly created Web accounts.

### Modified Capabilities

None.

## Impact

The Extension reuses its current session cookie and collection surface. Web and API authentication use the existing supported locale header and sign-in state. The Apple subscription response supplies the revised note to the existing WebView paywall without altering the native application bundle.
