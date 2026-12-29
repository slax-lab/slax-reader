## Why

Android rejects an article link after a title in shared text. The iOS extension accepts text in its activation rules but only reads URL and Safari items. Both miss text shared by apps such as Feedly.

## What Changes

- Save the first valid HTTP(S) link in shared text and retain separate title metadata. Ignore the surrounding text.
- On iOS, prefer the URL attachment and Safari result before trying text. Keep existing feedback, authentication, and timeout recovery.
- Distinguish a link found in text from text with no link in the existing redacted diagnostics.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `mobile-app-parity` covers incoming text with titles and links.
- `mobile-diagnostic-log` narrows the plain-text failure case to text without a usable link.

## Impact

Android ShareActivity, the iOS Share extension and its generated copy, diagnostic filtering, and native tests. No change to the save API, UI, or dependencies. Both platforms require a native rebuild.
