# Online feedback scope

## Excluded by the requester

- **P2-4 — Browser Back after opening the Reader from the Library.** The requester excluded this item from the online feedback batch on December 1, 2026. The existing Reader navigation remains in place.
- **P2-8 — Separate bookmarks for URLs that differ only by fragment.** The requester excluded this item from the online feedback batch on December 1, 2026.

## Deferred by the requester

- **P0-8 — Library startup fails with a file lock after registration.** On December 2, 2026, the requester deferred this item until there is a reproducible device case. This investigation reviewed the startup and recovery paths but did not obtain a device reproduction or an error code. Reopen when there is evidence that locates the failure in native storage ownership or SQLite initialization.
- **P2-2 — Extension collector activation in already-open tabs.** The requester deferred this item from the current batch on December 1, 2026.
- **P2-14 — Retry timing after a first RSS subscription returns HTTP 429.** The requester deferred this item from the current batch on December 1, 2026.

## Existing behavior retained

- **P1-5 — Web PowerSync recovery after a JWT expires.** On December 2, 2026, the requester opted to keep the existing recovery path. Web retries the sync connection with backoff and obtains fresh sync credentials when needed. If the main session has expired or the credential endpoint rejects it, Web uses its existing session recovery flow. Revisit this item if sync stays disconnected or reauthentication fails to restore it.

## Implemented and accepted

- **P0-2 — Resume Extension saves after sign-in.** On December 2, 2026, the requester confirmed hands-on acceptance of the resumed collection in the original tab.
- **P0-9 — Clarify Mobile AI chat availability on the iOS paywall.** On December 2, 2026, the requester approved the copy-only preview and confirmed hands-on acceptance after implementation. The paywall note identifies interactive AI chat as the feature coming to Mobile.
- **P2-1 — Preserve the new Web account's starting language.** On December 2, 2026, the requester confirmed hands-on acceptance of the Chinese registration flow. A new account uses the supported initiating language with a browser fallback. Existing accounts retain their saved preferences.

- **P2-11 — Labs guidance in the Mobile Add Content dialog.** On December 1, 2026, the requester accepted an interactive synthetic preview and later exercised the implemented flow on an iPhone 12. They approved the refined link style after it was aligned with View Original in the Reader header.

See the [approved follow-up scope](../openspec/changes/archive/2026-12-15-fix-online-feedback-follow-up/proposal.md) and the [verification record](../openspec/changes/archive/2026-12-15-fix-online-feedback-follow-up/validation.md).
