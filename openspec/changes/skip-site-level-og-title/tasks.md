# Tasks

## 1. Title selection

- [x] 1.1 Reproduce the slogan title with the live ReadFriends head and the rendered article title in `test/utils/titleParser.test.ts`. Add controls for GitHub, TechCrunch, V2EX, Vercel and a page without `og:site_name`.
- [x] 1.2 Skip a site-level `og:title` in `titleParserHandle` and remove the site suffix only from the fallback title. Run the focused parser tests.

## 2. Verification

- [x] 2.1 Compare the old and new title selection over live pages from many sites and confirm that only the site-level case changes. Record the result in `validation.md`.
- [x] 2.2 Run the API test suite, type checking, ESLint for the changed source and `openspec validate --all --strict`.
- [ ] 2.3 Save the reported ReadFriends page through the extension in a local environment and confirm the bookmark title, or record a declared gap. Run the local pre-push review before the pull request.
