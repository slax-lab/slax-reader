# Design

## Context

`ShareCollector` currently turns both missing authentication and HTTP 401 into English errors. `ShareViewController` uses the same presentation path for these and other failures. iOS Share cannot launch the containing application through the public extension URL-opening API. Mobile already has a pending-save journal, account-bound claim, retry, and discard in `SaveURLController` and `SaveURLHost`.

## Decisions

- Give the two authentication failures a typed result. Keep the source input for the explicit keep action and reuse the extension's existing request and timeout behavior for signed-in shares and other failures.
- Store the validated URL, optional title, and stable handoff ID in the existing App Group after the user chooses to keep the link. Use separate handoff storage to avoid changing shared authentication preferences. Give the user localized feedback only after the write succeeds.
- For a definitive 401, retain a one-way fingerprint scoped to the API origin and rejected credential. The main app compares it in memory and invokes the existing reauthentication transition only for the still-current matching session. The retained record has no bearer token. A fresh sign-in or different environment can claim that record normally.
- Feed the handoff into the existing Mobile save journal on app entry or foreground. Acknowledge the source record by ID through the existing receipt lifecycle. Enable confirmation for actual Share receipts on supported iOS versions independently of App Intents availability. Retain existing account fencing, URL validation, and save error handling.
- Coalesce unowned pending Share receipts by their validated URL, keeping the first position and first nonblank title. Write the duplicate's terminal receipt alongside the survivor before acknowledging it. Process receipts previously written by the single-link flow the same way.
- Present the Share receipts in the existing Mobile dialog pattern with a bounded list and separate actions. Confirm or discard the displayed IDs for the presented account. Bind the confirmed IDs in one journal write, then use the existing save worker to dispatch one URL at a time. While saving, keep the batch dialog open with progress and disabled actions. Once the batch finishes, show either a short success notice or a dialog listing the failures for retry or discard. Shortcuts retain their existing individual confirmation.
- Match the existing Mobile primary action with white labels on `#16B998` in the native handoff and app confirmation. The requester chose this pairing at 2.49:1 contrast. Emphasize the native sign-in instruction with a semibold label and a short brand-color accent.
- Prefer the title supplied by Safari's page preprocessing, then the host's optional `NSExtensionItem.attributedTitle`. When a host only shares the URL, show the URL. The signed-out preview does not make a new request to the shared website.
- Resume a previously confirmed batch using its journaled outstanding items. Report the number remaining because the current process does not have the original confirmation's full list.
- Keep diagnostic results low-cardinality. Record a stable authentication-required outcome through the existing diagnostic lifecycle and keep titles, URLs, and credentials out of diagnostics.

## Risks / Trade-offs

- The user must open Slax Reader and confirm. This is a new task step and warrants the optional requirements-discovery demo before any dependent implementation.
- Sign-in, account changes, and replay can overlap startup. Use the journal's existing account admission and acknowledgement semantics. The native source must retain a handoff until the app can handle it reliably and must keep a later handoff distinct from an earlier one.
