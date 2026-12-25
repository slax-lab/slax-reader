# Design

## Context

The production 1.17.12 ZIP has ten API permissions, host access for HTTP, HTTPS and local files, and content-script matches on `<all_urls>`. The reader panel mounts in the webpage from the content script. The published store listing identifies personally identifiable information, web history, and website content, and links to `https://starry.sg/privacy.html`. The rejected draft's fields require readback in the developer dashboard.

## Goals and scope

Use the production Chrome ZIP as the reference for permissions and the Extension's browser-side handling. Follow its verified requests through the services that receive the data. Use the existing Reader policy renderer and the existing GitHub release channels.

## Decisions

### Link permissions to running features

Start with the following source-based audit. Confirm necessity and scope against a packaged build. For each permission or pattern, record the feature, the narrowest working access, the observed exercise, and the resulting store justification.

| 1.17.12 access | Known use or next check |
| --- | --- |
| `sidePanel` | Remove from `apps/extension/wxt.config.ts`. The in-page panel is mounted by `src/entrypoints/content/index.ts`. |
| `storage` | Account-scoped state, settings, tab status and PDF operations use browser local or session storage. |
| `tabs` | Background bookmark status reads tab URLs outside explicit toolbar clicks. Verify which URL fields already follow from narrower host access. |
| `activeTab` | Compare the installed feature flows with it removed. Check toolbar, keyboard shortcut, context menu, and local PDF access in particular. |
| `scripting` | `background/browserService.ts` injects content and CSS into existing tabs. `background/articleFrame.ts` reads eligible article frames. |
| `cookies` | `background/sessionService.ts` handles the Slax login session. Identify the required Slax cookie scope and confirm its behavior with sign-out and account changes. |
| `contextMenus` | Right-click saving and related actions in `background/index.ts` and `background/browserService.ts`. |
| `alarms` | Periodic account locale and bookmark calibration in `background/localeAlarm.ts` and `background/index.ts`. |
| `offscreen` | `background/bridgeService.ts` opens the document that hosts the Reader synchronization bridge. |
| `webRequest` | Watches for unauthorized responses from the Slax `/x/ext-bridge` subframe. Check the minimum request filter and host scope with an expired session. |
| Host permissions and content-script matches | Evaluate first-party Slax origins, arbitrary HTTP(S) pages and eligible article frames, and `file://` separately. Check redundant domain patterns, whether page access can be reduced without losing ambient reading features, and behavior with local-file access both enabled and disabled. Include any generated permission or match introduced during packaging. |

### Trace data from the browser to the recipient

Record each flow's trigger, fields, local storage and lifetime, network destination, downstream recipient, purpose, and retention or deletion rule. Use disposable accounts, synthetic pages and PDFs, and redacted evidence. Review the release configuration and intercept requests from the Extension service worker, extension pages, content script and offscreen bridge where relevant.

| Flow | Audit starting point |
| --- | --- |
| Session and account | The Extension reads Slax session cookies and uses account identifiers, device identifiers or client metadata where applicable. Trace authentication and Slax API requests and record the account-scoped data cached locally. |
| Background bookmark status | The background listener reads eligible tab URLs on navigation and looks up bookmark state through the offscreen Web bridge. Check which information stays in the browser, which account data syncs, and whether any inspected URL leaves the browser for this flow. |
| User-initiated saves | The external webpage collector submits URL, title, metadata and page HTML, including eligible rendered article-frame content. The PDF flow submits an online PDF URL or uploads a selected local PDF with its basename. Follow the saves into snapshot processing and storage, including downstream fetches. |
| Reading and sharing | Trace selected text, highlights, notes and comments, shared links, feedback, and content or prompts sent for AI features. Identify when data is synced, passed to a confirmed service provider, or made available to other people. |
| Telemetry and diagnostics | Check Slax first-party events, metrics and bridge diagnostics, the bundled Google Analytics 4 provider and its automatic click events, and any configured uninstall feedback flow. Production release tooling deliberately supplies an empty GA4 API secret. Distinguish bundled code, requests that leave the browser, and events accepted by the provider. Treat any transmitted fields as disclosed data even when the recipient rejects the request. Record the trigger, field names, destination and observed outcome with secrets and user values redacted. |

Confirm hosting, sync, AI and other provider identities and retention rules with the production service owner where repository and running evidence do not establish them. Use actual durations or documented retention criteria, and link to the existing Reader deletion instructions. Clarify when a user action exposes content to other people. If verification identifies a data flow that cannot satisfy the store rules through accurate disclosure, record the required change for scope review before submission.

### Publish the policy and prepare matching store fields

Add a clearly labeled Chrome Extension section to both existing `apps/web/open_docs/{en,zh}/privacy.md` documents, and reconcile general statements about HTML collection and recipients with the verified Extension behavior. Use the live English Reader route at `https://r.slax.com/en/privacy` for the store field once the revised page is deployed. Verify the English and Chinese routes while signed out and include a Limited Use statement on the public policy.

Prepare a versioned field-by-field handoff in the change evidence. Start the single-purpose description with “Save web pages and PDFs to Slax Reader and use reading tools on saved content.” Include the justification for each final manifest permission the form requests, each data category with its evidence, each certification, the policy URL, and the public listing disclosure. Review the current three public categories alongside candidate categories such as authentication information, user activity, and personal communications. Include a category only when the verified data fits Google's definition. Explain applicable URL handling and any transmission outside a user-initiated save where users can see it before installation. Check the listing and existing installation experience against Chrome's prominent disclosure and informed consent requirements.

## Risks and trade-offs

- Narrowing a grant can break a background status check or saving from an already-open tab. Compare candidate permissions in running Chrome before retaining or removing a grant.
- A public privacy policy can cover both the currently distributed version and its replacement during rollout. Where their actual data handling differs, make the version boundary clear to readers.
- A missing dashboard session or an unconfirmed production processor can leave the draft comparison incomplete. Record the exact gap and obtain the operational evidence before claiming readiness for resubmission.

## Rollout

Build and verify the candidate with the existing release tooling. After the change requester decides the version, use the ordinary release channels. Verify the deployed policy before replacing the dashboard URL. Compare the stable ZIP, its checksum, the live policy, and the saved developer draft before the authorized operator resubmits. Record the store review outcome when independently observed.

[Chrome Web Store Program Policies](https://developer.chrome.com/docs/webstore/program-policies/policies) · [Developer Dashboard privacy fields](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy) · [Chrome Web Store data FAQ](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)
