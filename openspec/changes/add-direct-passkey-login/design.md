# Direct Passkey Sign-in on Web

## Context

The existing Passkey registration options require discoverable credentials. The login challenge already allows the browser to discover credentials for the relying party, but the server first requires a mailbox and uses it to constrain account lookup. The current Web page and modal use that path through the inline email form.

## Goals / Non-Goals

Use the selected credential to identify an existing account and complete the existing sign-in lifecycle. Preserve the mailbox-scoped challenge, verification, remembered-email and conditional autofill behavior for existing callers. Keep the change within the current login and Passkey routes, repository boundaries, and application profiles.

## Decisions

### Use the system credential choice

Place email and direct Passkey actions in a split row with a vertical divider below the configured providers on Web `/login`. Use a full-width email action when the shortcut is unavailable. Reuse the existing manual browser capability criteria. Show the action only when `readLastLoginEmail()` returns a valid address in the current browser and site. Reuse its behavior for missing, invalid or inaccessible storage. Keep the existing email form and the Passkey action inside it available under their current conditions. Let the dedicated page use the email form’s open state to fade and collapse the main methods as the form moves into their space. Collapse and expand the two panels in the same transition so the card height follows their combined heights continuously. Exclude the inactive panel from keyboard and assistive technology navigation during the transition. Keep the form’s existing initial focus and return focus to the email action on cancel. Switch immediately in e-ink and under reduced motion. A restored code step starts in the expanded panel. Mount the shortcut inside the existing invitation gating and request no options until activation. The modal retains the current email form.

Both Passkey actions on the dedicated page share a 20 px monochrome account outline paired with a compact vertical key. Align it with the email action, inherit the button text color across themes, and let the translated button label name the action. Add the approved glyph through the existing Web icon registry.

### Extend the existing login mode

Extend the challenge and proof contracts with an explicit discoverable variant within the existing endpoints. Preserve the existing challenge records and required-email payloads for the mailbox path. Use the existing Redis expiry and atomic challenge consumption for both modes, enforcing that the proof mode matches the stored challenge. The direct route mode has the same generic challenge option shape and contains no account identification or credential list.

Resolve ownership by the credential ID and configured RP in the existing Passkey repository. Within the existing account transaction, recheck the active account, verified mailbox, and credential before verification. A discoverable assertion requires the returned user handle to match the credential owner's registration handle. Reuse the verifier for challenge, signature, origin, RP ID and user verification, plus the existing counter and login metadata updates and session adoption. Email-scoped client and server behavior stays compatible through rolling deployment.

### Continue through the Web sign-in page

Reuse the existing session completion, navigation lock, attribution and safe return-target handling. Use the remembered address only for shortcut visibility. The system credential selection determines the account, and the shortcut does not include the remembered address in its requests or write it back. Give it the same page-lifetime and sign-in ownership protections as existing methods. End the competing attempt when the reader switches methods. Present loading, quiet cancellation, and actionable errors with the existing tokens and status patterns. When the same browser result covers cancellation and missing credentials, restore the sign-in choices without claiming a cause.

## Risks / Trade-offs

- The remembered address is local to the current browser and site. Signing in on a new browser or clearing site data can make the shortcut unavailable until the address is remembered again. A cached address can also exist without a saved Slax Reader key. The user can cancel or use the existing email and provider methods, and the browser can offer another device where supported.
- The system credential chooser is platform UI. The Web page owns the entry, pending and recovery states. Where the shortcut is enabled, verify layout and focus behavior in light, dark, and e-ink at desktop, 768 px and the narrow Web viewport.
- A stale or deleted credential can still be presented by a credential manager. Continue to signal unknown credentials only on the existing server-confirmed RP-specific error.

## Migration Plan

Deploy the additive API behavior before the Web shortcut. The Web change can be rolled back while older clients continue to use their existing mailbox-bound requests.
