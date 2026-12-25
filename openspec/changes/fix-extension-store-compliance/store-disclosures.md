# Chrome Web Store disclosure draft

Release candidate `1.17.13`, item ID `gdnhaajlomjkhahnmiijphnodkcfikfd`. Match this draft against the stable release ZIP, live policy, and saved dashboard fields before review. The operator can paste the English text below into the corresponding fields.

## Single purpose

> Save web pages and PDFs to Slax Reader for later reading, and use Slax Reader's bookmark status, annotations, sharing, and AI reading tools on saved content.

## Permission justifications

| Dashboard field | Copy |
| --- | --- |
| `storage` | Stores extension settings and identifiers, account-scoped UI state, tab bookmark indicators, and temporary save and PDF progress in Chrome. |
| `scripting` | Starts the Slax Reader collector and styles in supported tabs that were already open at installation, restores the collector when necessary, and reads eligible embedded article content when the user saves a page. |
| `cookies` | Reads and monitors Slax Reader's own session and device cookies for sign-in, sign-out, account changes, and authenticated requests to Slax Reader. The extension limits these operations to Slax cookies. |
| `contextMenus` | Adds Slax Reader actions to Chrome's page context menu so a user can save the current page or PDF. |
| `alarms` | Periodically refreshes the signed-in account's language and bookmark synchronization state while the extension's background worker is idle between events. |
| `offscreen` | Opens the Reader synchronization bridge in an offscreen document so the extension can look up synced bookmarks, update saved indicators, and keep bookmark and notification state in sync with the user's account. |
| `webRequest` | Observes completion status for the Slax Reader synchronization iframe only. A 401 response tells the extension to clear an expired Slax session. |
| `http://*/*` and `https://*/*` | Slax Reader can work on the ordinary sites the user reads. It displays in-page reading controls and saved status on supported sites, and captures the selected page and eligible article-frame content when the user saves. The same grants cover HTTPS requests to Slax Reader and access to its sign-in and synchronization origins. |
| `file:///*` | Supports saving a local PDF opened by the user. Chrome's separate file access setting controls whether the extension can read that PDF. If access is disabled, the extension can direct the user to the Chrome file access setting. |

The candidate omits `sidePanel`, `tabs`, and `activeTab`. If the dashboard prompts for remote-code use, use the inspected stable ZIP as evidence. The candidate uses packaged executable code and exchanges data with remote endpoints.

## Data usage checkboxes

| Category | Draft selection and evidence |
| --- | --- |
| Personally identifiable information | **Select.** Slax account identifiers and profile information are used for the signed-in experience and synchronization. |
| Authentication information | **Select.** Slax session cookies and tokens authenticate requests and maintain the signed-in state. |
| Personal communications | **Select.** User-entered comments, feedback, and AI chat messages are transmitted for those features. |
| Web history | **Select.** The extension reads eligible tab URLs for bookmark status. It sends saved URLs only as needed for the requested operation, including a server lookup for Slax Reader links and any URL included in an applicable control interaction event. |
| User activity | **Select.** The extension records relevant toolbar views, control actions, and operational heartbeat events. |
| Website content | **Select.** User-initiated saves send webpage HTML and metadata, an online PDF URL, or the name and bytes of a local PDF. Reading and annotation features can use saved content or selected text. |
| Location | **Select.** Google includes IP addresses in this category. The feedback API reads Cloudflare's connecting IP, stores it with the report, and can include it in the Feishu support notification. |
| Health information | **Leave clear.** The extension has no health-data feature or structured health inputs. Users can choose arbitrary source material, disclosed under website content. |
| Financial and payment information | **Leave clear, subject to production review.** The extension displays Reader plan or notification information. The observed flows do not collect payment credentials or payment transactions. |

## Public listing disclosure

> Slax Reader saves web pages and PDFs to your Reader library. When you save a webpage, the extension sends its URL, title, metadata, and rendered page HTML to Slax Reader. Saving an online PDF sends its URL. Saving a local PDF uploads its file name and contents if you allow Chrome file access.
>
> When you're signed in, the extension checks eligible tab URLs to show saved status. It uses a browser-side copy of your bookmarks for external sites and can check Slax Reader links with the Reader service. It reads your Slax session to keep you signed in. Annotations, sharing, and AI requests use relevant content and inputs. Feedback can include your IP address. The extension also reports its own views, control interactions, and diagnostic events to operate and improve these features. See the privacy policy for recipients, storage, retention, and deletion.

## Privacy policy URL and certifications

Set the URL to `https://r.slax.com/en/privacy` after confirming the updated Chrome Extension section is readable while signed out. Verify the corresponding localized copy at `https://r.slax.com/zh/privacy`.

Review and attest to each of the dashboard's three statements against the production data handling confirmed for this release:

- User data is not sold or transferred outside the Web Store policy's approved cases.
- User data is used and transferred only for the item's disclosed core purpose and related permitted operations.
- User data is not used or transferred for creditworthiness or lending.

Before recording the certifications, confirm any production-only processor and retention settings listed in the validation record and read back the final data categories. In the production-profile test the browser attempted a GA4 request with no Measurement Protocol credentials. Confirm the purpose of any retained Google Analytics transmission before certifying that it is needed for the disclosed purpose. Check that the published listing explains the background URL lookup, user-initiated uploads, IP handling for feedback, and relevant activity reporting before installation. The approved task prepares this text locally. Dashboard changes, draft readback, and submission are later operator steps.

[Dashboard privacy guidance](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy) · [Chrome Web Store data policy and category guidance](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq)
