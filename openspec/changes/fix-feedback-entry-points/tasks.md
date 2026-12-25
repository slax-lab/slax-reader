# Tasks

## 1. Client routing

- [x] 1.1 Change Web settings and onboarding to `inbox`; update the existing User assertion and cover onboarding. Run the affected page and modal tests to verify general submissions omit bookmark identifiers.
- [x] 1.2 Route Mobile document feedback through `bookmark_detail` and narrow the reader port. Exercise both reader actions and verify UUID, URL and entry point in plain and diagnostic submission tests.

## 2. Verification

- [x] 2.1 Run Mobile check and bundle, relevant native checks and strict OpenSpec validation. Record results in `validation.md`.
- [x] 2.2 Exercise Web submissions and Mobile reader feedback on Android and iOS, checking the outgoing report and success behavior. Record real and substituted dependencies, gaps and human acceptance before PR delivery.
  - Web preview accepted. Android and iOS coverage was limited to mounted host profiles; native device checks remain unverified as documented in `validation.md`.
