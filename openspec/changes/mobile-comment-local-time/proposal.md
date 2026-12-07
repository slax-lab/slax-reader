# Proposal

## Why

An HTML Reader comment can appear eight hours early in Shanghai when the stored UTC timestamp has no zone. The embedded Reader treats the value as device-local before passing it to the native comment panel, which then formats the wrong instant.

New users without a nickname see an unknown-user label on their own comments. The comment panel can identify the current author from the existing Reader identity.

## What Changes

- Interpret supported stored comment timestamps with the existing Mobile timestamp policy before passing annotations to the embedded Reader.
- Display the same device-local time for the same instant in HTML and PDF comments and replies, including after a locally created comment is replaced by its synchronized row.
- Display a public nickname when available. For a missing nickname, distinguish the current user from other readers in the comment list and reply composer.
- Suppress author names in the reply composer when a shared collection hides profiles.

## Capabilities

### Modified Capabilities

- `mobile-reader-parity` clarifies the timestamp and author-display contracts for comments and replies.

## Impact

- Mobile Reader annotation mapping, comment presentation, and existing HTML, PDF, and mounted-host tests.
- Persistence, PowerSync configuration, comment permissions, and the existing timestamp format stay as they are.

## Review

The requester approved implementing the author-label and timestamp repairs together on 2026-12-01 after reviewing the proposed behavior in conversation.
