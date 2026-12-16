# Design

## Context

See [the proposal](proposal.md) for the user problem. Today `BrowserService.openCollectPopup` dispatches a ready PDF to `openPdfSave` and returns no submission. The popup then closes. The injected `pdf-save.html` frame owns the checks, file, request and abort controller. Its Vue view auto-closes after success. The native PDF fallback handles permission and injection recovery. Sending all PDFs there would reject online sources as injection failures and tie local work to popup lifetime.

The current operation record contains neither the account nor the returned reader UID. The toolbar lookup immediately returns unsaved for non-HTTP sources. The changes below address both gaps.

## Goals / Non-Goals

Separate the lifetime of an explicit save from its visible feedback. Keep one submission and one source of progress across toolbar, shortcut and context-menu entry. Reuse the existing PDF endpoints, frame binding and upload validation.

No persistent local file index, byte storage, new browser permission, backend job service, automatic replay or guarantee of surviving source destruction. The popup shows stages, without estimating a byte percentage.

## Decisions

### Keep execution in the existing source-bound extension frame

1. On Save, send the existing toolbar command for the captured tab. Once the background receives it, continue dispatch even if the response channel closes. Preserve the bounded readiness probe, HTML route and PDF detection. Missing file access, unsupported schemes and failed injection return recovery in the card without starting a request.
2. For a confirmed PDF, have the background start or join the operation and return its status to the popup. Use the existing isolated source controller and verified PDF frame. Separate request ownership from presentation in `PdfSave.vue` and `pdfSurface.ts`. For toolbar saves mount the frame hidden, outside keyboard navigation and the accessibility tree. Skip focus, visible rendering, overlay motion and the inline close timer. Never use a URL flag as authorization.
3. Let the bound frame run the existing checks and request independently of popup mount, unload and tab focus. Publish progress and the terminal result through the background. Release bytes and listeners on completion. Remove the hidden frame after its result is recorded. A context-menu save that starts first keeps its visible overlay and normal success timeout. A second entry point joins the active operation without mounting another executor. A later context-menu invocation can display the current local receipt in its overlay with the same UID, title and expiry.

Running the request in the popup would lose its owner on dismissal. A second execution system in the service worker or shared offscreen bridge would duplicate the existing file and session handling. The bound frame already runs both flows and naturally follows the source document lifetime. Confirm its behavior under real tab switching with a delayed browser fixture before finishing the UI.

### Reconcile progress with bookmark state

Extend `pdfOperations.ts` using its serialized transitions, session storage, 15-minute expiry and limit of 20 records. Match by originating tab, current navigation and account, independently of presentation. Keep the initiating surface, operation ID, verified owner, stage, safe failure kind and validated local result UID and title where applicable. Keep existing submission guards separate from display stages. Never store file bytes or tokens. Retain the terminal receipt when tearing down the hidden frame. Invalidate on navigation, removal or account change.

Read the matching operation before the non-HTTP shortcut in `readPopupBookmark`. On open, subscribe to operation changes and request a scoped snapshot. Refresh on subsequent changes and sync updates. Keep normal snapshot reads free of storage writes. For an active toolbar save, check the bound frame on demand. Only a lost executor or an unreported completion requires a state transition. The frame can resend the retained result through the verified completion handler without replaying the request. Use the existing account and stale-response checks. While resolving, reserve the primary slot. Never replace active work with an unrelated empty bookmark lookup.

| Operation | Action card | Resolution |
| --- | --- | --- |
| Checking, reading or sending | Disabled saving button and separate Cancel | A terminal result or explicit cancellation ends progress |
| Online accepted | Submitted and Inbox | Existing normalized URL lookup enables View details when readable, or retry on confirmed failure |
| Local confirmed | Saved, then View details | Validate the positive numeric ID and nonempty UID, then use that UID for the reader |
| Blocked or failed | Localized explanation and applicable recovery | Recheck on explicit retry, offer Inbox for uncertain outcomes |

Use the existing toolbar reader action with the validated local receipt when applicable. Never query the Web bridge with a file URL. Once a local receipt expires or the document is replaced, Save is available again. An online bookmark continues to use normal sync after the receipt expires. A filename alone cannot identify a document.

### Keep control and acquisition separate

Accept toolbar status and control requests only through the verified action popup. Resolve the source and account in the background. For Cancel, verify the operation identity and target the bound executor. For Retry, verify the previous outcome and create a fresh attempt only after the earlier attempt has stopped. Preserve the exact document, frame binding, owner and source checks for privileged reads and results. The popup receives presentation data and never owns file bytes. Display a safe basename when no metadata title is available.

A popup dismissal sends no cancellation. Explicit Cancel interrupts checks or aborts the client request where possible. Preserve uncertainty after transmission. Retry requires a fresh user action and rechecks the original source, permission, session and eligibility. A lost completion message must leave a confirmed result available from the live frame for reconciliation. Recover that result before discarding the frame. If the executor disappears without a known outcome, offer recovery without automatic resubmission.

### Reuse the toolbar layout

Keep the brand, title, primary slot, Inbox and reminder. Use the existing saving treatment and reduced-motion states. Put stage-specific help, Cancel and retry controls in the card. Expand the permission state for the existing illustrated steps and settings link. Allow scrolling for longer guidance within browser limits. Keep keyboard focus visible and announce changes once in both locales. The popup remains open until normal browser dismissal or an explicit navigation.

## Risks / Trade-offs

- **Source dependency** — A discarded, closed or navigated source can destroy its frame. Invalidate the old operation, prevent submission for a replacement and never claim a failed or successful server outcome without evidence.
- **Concurrent signals** — A late progress event could obscure completion. Accept updates only for the current owner and operation. Preserve an acknowledged result across notification or local sync failures.
- **Transient local status** — The receipt covers the current document and session window only. Longer recognition would require a separate local identity and privacy decision.

## Migration Plan

Ship the routing, popup and operation changes together. Ignore legacy records without a matching account for toolbar display and let them expire without replay. No data migration is required. Rolling back restores the earlier toolbar dispatch and overlay. Verify a fresh explicit save after extension reload in either direction.
