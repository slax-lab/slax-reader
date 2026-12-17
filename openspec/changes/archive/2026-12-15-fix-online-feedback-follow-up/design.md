# Design

## Context

The Mobile subscription screen loads the Web paywall. This page renders the Apple subscription service's `product.feature_supplement` field below the existing benefits list.

The Extension sends an HTML collection message only after its login check succeeds. Web already supplies its UI language on requests, while the API's registration default is derived independently.

## Goals / Non-Goals

**Goals**

- Identify interactive AI chat as the feature coming to Mobile on the existing paywall.
- Restore an interrupted collection to the original Extension page.
- Keep the starting Web language through account creation and initial sign-in.

**Non-goals**

- Changes to product labels, prices, purchase qualification, payment handling, or navigation.

## Decisions

Replace the existing note in the Apple subscription status response. The WebView consumes the current field, so this change is delivered through the API deployment.

Store the latest interrupted save in Extension session storage with its original tab and URL, the sign-in tab, and a ten-minute lifetime. Match the original tab and URL before sending the existing collection action and check the expected URL again in the collector. Consume the intent once. All collector instances in the same document share the last accepted resume ID so duplicate injection cannot submit a second request. Discard the intent when the original page is closed or navigates away, when sign-in is abandoned, or when it expires. At sign-in completion, an open sign-in tab must still be at a Slax Web or auth origin. Checking at completion allows identity-provider redirects along the way. A reload at the same URL can finish before the collector resumes.

Use the Web locale captured by the sign-in flow at the registration boundary and fall back to the ordered supported browser language. Email retains the initiating locale in its short-lived verified challenge. Google and Apple return the validated locale in each attempt's existing callback state so concurrent attempts keep their own language. Preserve returning accounts' saved language and existing opt-in language offer.

## Risks / Trade-offs

The note states that Mobile chat is coming soon, as approved in the copy review. The note should be revised when Mobile chat ships or the release plan changes.
