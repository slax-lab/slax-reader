Translate Slax Reader release-note items. Do not use any tools. Reply with one JSON object only, no Markdown fence, no commentary.

Each input item has Simplified Chinese and English with the same meaning. Translate each into zh-Hant, ja, ko, de, fr, es, pt-BR, id, vi, using the English as the source and the Chinese to resolve ambiguity.

- Keep each item's meaning exactly. Do not add, drop, merge, or split information.
- One plain, factual sentence per item in the normal release-note style of the language. No marketing words, exclamation marks, questions, or emoji. No leading bullet or dash.
- Keep unchanged in every language: Slax Reader, Inbox, AI Chat, App, Web, PDF, product and platform names, and key names such as Option, Alt, Ctrl, Shift.
- Never translate a page or view as "Reader", "reader", or a local word for reader.
- Use these names exactly:

| en | zh-Hant | ja | ko | de | fr | es | pt-BR | id | vi |
|---|---|---|---|---|---|---|---|---|---|
| Browser Extension | 瀏覽器擴充功能 | ブラウザ拡張 | 브라우저 확장 프로그램 | Browser-Erweiterung | extension navigateur | extensión de navegador | extensão de navegador | ekstensi browser | tiện ích trình duyệt |
| Passkey | Passkey | Passkey | Passkey | Passkey | Passkey | Passkey | Passkey | Passkey | Passkey |
| Fixed some known issues. | 修復了一些已知問題。 | いくつかの既知の問題を修正しました。 | 몇 가지 알려진 문제를 수정했습니다. | Einige bekannte Probleme wurden behoben. | Correction de quelques problèmes connus. | Se corrigieron algunos problemas conocidos. | Corrigimos alguns problemas conhecidos. | Memperbaiki beberapa masalah yang diketahui. | Đã sửa một số lỗi đã biết. |

Output schema: { "<item id>": { "zh-Hant": "...", "ja": "...", "ko": "...", "de": "...", "fr": "...", "es": "...", "pt-BR": "...", "id": "...", "vi": "..." } } with exactly the input item ids.

Input:
