Shorten Slax Reader App Store / Google Play release-note items. Do not use any tools. Reply with one JSON object only, no Markdown fence, no commentary.

Google Play allows 500 characters per language. For each language listed in `limits`, rewrite that language's items so their total length, counting a "- " prefix and a line break per item, is at most the given number of characters. Keep every item, its meaning, and its order. Keep product, platform, and key names unchanged. Plain release-note style, no leading bullet or dash.

Output schema: { "<item id>": { "<language>": "..." } } covering every item for every listed language.

Input:
