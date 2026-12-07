# Design

## Context

The public reader currently puts SnapshotForkButton beside Share. Its 13px muted text, 14px outline star and transparent surface give it the same priority as a secondary tool. useBookmarkFork combines pending and successful copies. The add_url acknowledgement can have an empty bookmark ID. It cannot prove copied content is ready. Native LibraryScreen.ContinueBanner provides the reference for a non-blocking surface above the safe area.

## Goals / Non-Goals

The reader should be able to identify the destination before acting, continue reading throughout copying, and distinguish a saved copy from a sent email. The scope is mobile Web and desktop Web. The native app, import behavior, OTP flow and the existing authorized copy operation keep their current responsibilities.

## Decisions

### Placement, copy and motion

Keep one action controller across viewport changes. Desktop uses an accent-filled header action beside Share. Mobile uses a single bottom card with a left-aligned reason and right-aligned action. Avoid a scrim or focus trap. Integrate the card with the existing mobile bottom toolbar area, offset the notes entry and player controls using actual occupied height, and yield to an open panel or login dialog. Add end-of-article space including safe area so the last line remains reachable.

| Stage | Desktop | Mobile card |
| --- | --- | --- |
| Ready | 稍后再读 / Save for later | 把这篇文章存起来 / Save it for later · 稍后再读 / Save |
| Working | 正在保存… / Saving… | 正在保存文章… / Saving this article… |
| Confirmed | 已保存 / Saved, with a saved-articles tooltip on hover or focus | 文章已保存 / Article saved, with text-only feedback |
| Receipt scheduled | 阅读入口已发至 {email} / Reading link sent to {email}, falling back to generic email copy | Same wording in the success card |
| Failure | 未能保存这篇文章 / Couldn’t save this article · 重试保存 / Try again | Explain the actionable cause and offer retry |
| Revisit | Inbox checkmark and an actionable saved button | Compact header status, with the bottom area released |

Use the Web theme tokens and the approved inbox checkmark for saved states. Its shape distinguishes a copy from the star action. Desktop follows the supplied demo: the header button opens saved articles, its tooltip appears under the button on hover or focus, and the email toast briefly replaces it on a newly confirmed save with a scheduled receipt. Use a short UI transition before the toast and dismiss it after six seconds. Anchor both surfaces below the header rule and let long addresses wrap. Show immediate button progress without an artificial delay. Explicit failure and a timed-out status check retain actionable feedback.

Keep the mobile card, its safe-area treatment and its rise-and-fade motion. A pointer-transparent gradient fades article content above the card and reaches the reading background at the card edge. Cap the mobile card at 400px and use at least 20px inline clearance, including safe-area insets. Keep the ready and busy action beside the text and present only text after publication. Fit the confirmed card to its text within the available width, with enough room for short messages and wrapping for long addresses. While visible, the confirmation stays for six seconds, then slides down and fades together with the lower backdrop. Release the reader controls’ occupied space after the exit. Keep the article’s existing bottom clearance for the current reading session to prevent a scroll jump at the end of the article. When the focused mobile action is removed on success, focus the confirmation without scrolling. If the confirmation still has focus when dismissed, transfer focus to the saved header status. Preserve touch targets of at least 44px, keyboard focus and independent status announcements. Use static state changes in e-ink and reduced motion.

### Resolve publication separately from admission

Track submitting, accepted/processing, confirmed and retryable states scoped to viewer, source and the current save attempt. Resolve the initial state from authenticated viewer metadata. While processing, use bounded, visibility-aware metadata-only refresh through the existing authorized metadata path, avoiding repeated article-body downloads. Reconcile again on foreground or explicit status refresh after the bounded window. Transient inability to read status leaves the copy processing. Stop observers on route/account change. A fresh login continuation may arrive after copying already finished. Preserve the explicit save intent across that return so a new completion can still be distinguished from an ordinary revisit.

### Send and report a receipt from the server

Identify public reader intents in submitBookmarkFork, including finishSnapshotSave. Keep the marker optional on the shared add_url contract. Use the server account, source and authenticated admission timestamp, including first admission after sign-in. Compare with sr_user.created_at using elapsed time, with an exclusive 24-hour upper bound. Preserve eligibility across asynchronous copying. Validate reader URL, source authorization and ownership through the normal Fork path. A client never supplies the recipient or decides age eligibility.

Resolve a deliverable identity at admission in this order: verified email binding, Google, then Apple. Skip synthetic placeholders and accept genuine relay addresses. Return the optional `fork_receipt: 'queued_generic'` marker only for a new background job that is eligible for mail. The existing login continuation carries just the marker and the account-bound intent. The address does not travel in the save response or public metadata.

Dispatch through the existing background workflow after a successful publication. Use the same Resend sender and transport as verification codes. Recheck the active recipient at sending time. Distinguish explicit saves by admission revision in the provider idempotency key so a retry of the same delivery does not send twice and a later successful explicit save can qualify again. No receipt table or account field is required. Provider failure is independent of bookmark state.

The reader checks publication status only. After a successful save with the marker, read the existing current-account profile email from the persisted user store. Use the generic message if the profile is not ready or its email is unusable. The presentation intentionally treats scheduling as sufficient for the approved email wording, so a later provider failure cannot retract the message.

### Receipt copy for review

| | Simplified Chinese | English |
| --- | --- | --- |
| Subject | Fork 成功，文章已保存 | Fork Success — your article is saved |
| Body | 已经把《{title}》存好了。想看的时候，打开 Slax Reader 就能找到。 | You now have your own copy of “{title}” in Slax Reader. When you’re ready to keep reading, you’ll find it in your bookmarks. |
| Plain-text navigation | 打开 Slax Reader → https://r.slax.com/ | Open Slax Reader → https://r.slax.com/ |

Use “已经把这篇文章存好了。” or “You now have your own copy of this article in Slax Reader.” for a missing title. Keep the link address fixed and the article title in the plain-text body. The link opens Slax Reader's home, while the desktop saved button opens saved articles.

## Risks / Trade-offs

- Source pages can load before viewer metadata. Keep the CTA unavailable until the viewer state is known.
- Use the same key for bounded provider retries. The UI message acknowledges scheduled delivery and does not observe provider status.
- Mobile notes and podcast/PDF controls may occupy the same edge. Exercise coexistence with actual content, long localized strings, open panels and the narrowest supported viewport before shipment.
- The save-response marker is additive. Existing clients can ignore it. The existing content response continues to carry publication state.
