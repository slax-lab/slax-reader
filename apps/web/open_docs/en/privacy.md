**Last Updated: Dec 24, 2026**

## Introduction

Welcome to the website and products operated by Starry.sg.

In this privacy policy, we explain what personal information we collect, how we use and disclose that data, and your choices regarding our handling of your data. This privacy policy is incorporated into our terms of use and forms a part of it.

## Important Notice

Before using our products, services, or submitting any personal information to us, please carefully read this privacy policy and contact us if you have any questions. Your use of the services signifies that you agree to the practices described in this privacy policy. If you do not agree to this privacy policy, please do not access the website or use the services in any way.

## The Information We Collect

This notice applies to information collected or submitted on the Slax Reader website, in the Chrome extension, and through Slax Reader applications and services for iPhone, iPad, Android, Kindle, and other devices and platforms.

Slax Reader occasionally needs to collect information for convenience, practicality, or technical requirements. This information includes:

- Your chosen username, which may be your email address or name. A username is technically required so you can log in from multiple computers and devices. We encourage you to use your email address to make "forgot password" functionality possible.
- Page URLs, titles, metadata, and content you save to Slax Reader through its website, apps, extensions, or an app that uses our API. See the Chrome extension section below for details about page HTML and PDF uploads.

We may also use "cookie" technology. Among other things, we may use cookies or other tracking technology for the purposes of helping you navigate between pages efficiently to spare you from having to re-enter that information each time you visit.

## Slax Reader Chrome Extension

The uses and recipients described in this section govern data from the Chrome extension.

### What the extension handles and why

- **Sign-in and synchronization.** The extension reads Slax session and device cookies. It uses the session token to authenticate requests to Slax Reader, and a Slax device identifier or a browser-generated identifier to associate extension events with the device. It uses account information such as your account identifier, profile, and language to keep the extension and Reader in sync.
- **Bookmark status while browsing.** When you are signed in, the extension checks eligible tab URLs in the background to show whether a page is already saved. It looks up external page URLs in the copy of your bookmarks synchronized to your browser. For Slax Reader links it can send the link to the Slax Reader API to check whether a copy is in your library.
- **Saving pages and PDFs.** When you choose to save an external page, the extension sends its URL, title, site icon, description, and a copy of its rendered HTML to Slax Reader. The copy can include content visible in an embedded article frame or after you sign in to the source site. When you save an online PDF, the extension sends its URL so Slax Reader can retrieve it. When you save a local PDF and allow Chrome file access, the extension reads the file on your device and uploads its contents and file name to Slax Reader. Slax Reader uses these inputs to create a saved copy, extract text, and make it available in your library.
- **Reading, sharing, and feedback.** Slax Reader receives information needed to sync the highlights, notes, comments, tags, and reading actions you make. When you request AI help, it may process the relevant saved text, selection, prompt, and conversation context. People with access to an item you share can see the shared content, annotations, and profile information you choose to include. Feedback you send can include your message, the related article URL, browser and operating system details, your IP address, and your follow-up preference. We associate your feedback with your Slax account so our team can review it and follow up when you allow it.
- **Usage and diagnostics.** The extension sends Slax Reader usage events such as toolbar views, button actions, and service heartbeats, with event time, account or device identifiers, client version, locale, and browser information as applicable. The extension can send Google Analytics 4 interaction events for its own controls. These can include an analytics client or session identifier, browser language, screen size, user agent, and the clicked control's identifiers, label, or link destination. The Reader component that synchronizes the extension can send operational diagnostics to Cloudflare, including error details, timing, route, client information, and account or device identifiers where available. We use this information to measure and troubleshoot the extension and related Reader features.

### Processing and recipients

Slax Reader receives account data, saved content, and usage data over HTTPS. Cloudflare provides hosting, storage, and diagnostic infrastructure, and PowerSync synchronizes account and bookmark data with the browser. If you choose Google or Apple sign-in on the Reader website, your chosen provider handles the sign-in.

Google Cloud processes text and prompts for AI reading features, and Google Analytics receives extension interaction and service events when sent. We also use specialized services for content retrieval, search, media processing, safety checks, and support. See [Extension data recipient details](#extension-data-recipient-details) for the services involved and what they receive.

### Storage, retention, and your choices

The extension uses Chrome storage for settings, identifiers, and recent account and bookmark state. Browser-session storage holds tab status and pending saves. A page save waiting for sign-in can resume for up to 10 minutes. The extension uses a 15-minute window to resume or check a PDF save. The Reader sync service also keeps a local copy of bookmark records in the browser. Persistent extension data can be cleared by removing the extension. You can sign out to end the extension's account access and control site access and local file access in Chrome.

Slax Reader stores account records, saved items, and reading data to keep your library available. You can delete saved items in Reader or [request account deletion](/how-do-i-delete-my-account). Account deletion revokes account access and starts cleanup of your library and associated reading data. Readers who already saved a copy of a shared item can retain that copy. Feedback reports may remain available to our support team after account deletion. Usage and error records, backups, and provider records are managed under separate retention schedules. For questions about retention or a deletion request, contact us at [reader@slax.com](mailto:reader@slax.com).

Slax Reader's use and transfer of information received from Chrome APIs adheres to the Chrome Web Store User Data Policy, including its Limited Use requirements. We use extension data to provide or improve its disclosed reading and saving features and related operations. We do not sell extension data or use it for personalized advertising, creditworthiness, or lending.

## How We Use Your Personal Information

We collect and process all your personal data in accordance with relevant data protection regulations, particularly the General Data Protection Regulation (GDPR). We may use the collected personal information for:

- Providing and managing access to our services
- Providing new features or new services
- Product optimization, performance optimization, and troubleshooting
- Responding to your inquiries, comments, feedback, or issues
- Sending administrative information
- Preventing fraud, criminal activity, or abuse of our services
- Compliance with legal regulations

## Sharing and Disclosure of Personal Information

We do not rent or sell your information in personally identifiable form to anyone for profit. However, we may share your personal information with:

### Third-Party Vendors

We engage vendors to provide services on our behalf, such as:

- Business analytics
- Customer service
- Marketing
- Distribution
- Payment processing

### Business Partners

- We may share information with partners for joint service provisions
- We do not control the privacy practices of these third-party partners

### Legal and Business Requirements

- Compliance with legal requirements
- Business transfers during mergers, acquisitions, or restructuring

## Disclaimer

### Service Commitment

- We provide services with reasonable technology and prudence
- We may determine the maximum storage period of your data

### Service Termination

- We will announce service termination at least 30 days in advance
- After the deadline, we can terminate the service and stop data download services

### Liability Limitations

We are not liable for service interruptions caused by:

- Government policy changes
- Natural disasters
- Wars
- Communication line interruptions
- Hacker attacks
- Computer virus intrusions
- System adjustments
- Network failures

## Extension data recipient details

- **AI, search, and safety.** Google Cloud (Vertex AI and Gemini) processes relevant text and prompts for AI reading. Jina AI processes eligible text for search indexing. OpenAI may receive saved titles, text, and image URLs for safety checks. DeepSeek and AssemblyAI process eligible media content for article generation and transcription.
- **Content retrieval.** When Slax Reader retrieves a saved URL, the source site can receive the request. Depending on the source and retrieval method, TikHub, Dajiala, Zyte, Scraping Robot, or Apify may receive requests for supported article, social, or media content.
- **Support and service events.** Feishu can receive support notifications containing submitted feedback, account contact details, and technical information such as your IP address, as well as moderation or operational alerts about saved items. Google receives events sent to Google Analytics. A service event such as confirmation that feedback was submitted can include your Slax account identifier.

## Contact Us

If you encounter:

- Product issues
- Technical malfunctions
- Security concerns

Please contact our technical support at: reader@slax.com

By using our services, you agree to these terms.
