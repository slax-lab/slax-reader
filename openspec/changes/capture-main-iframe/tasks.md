# Tasks

## 1. Regular article capture

- [ ] 1.1 Confirm the rendered frame representation for the reported URL with an authorized Zyte browser response. Check that the selected child contains the opening and closing text, and use a minimal synthetic equivalent for tests. If the provider cannot supply this, report the gap before changing the acquisition approach.
- [x] 1.2 Normalize one article frame using existing parser utilities and article sanitization. Exercise both parsers and verify child-relative resources, outer identity, nonempty HTML/text, and exclusion of controls and nested frames. Verify short articles, image-only pages and incidental embeds keep their current behavior.
- [x] 1.3 Integrate the pre-publication check and shared browser recovery into the regular capture path. Extend crawl and workflow tests to assert one recovery at most, no direct frame fetch, no retry after browser or target errors, one write on success and none on an unresolved inline or remote shell.

## 2. Extension save

- [x] 2.1 Collect only an eligible direct document during an explicit save using existing permissions and the detached page copy. Test same-origin, permitted cross-origin, navigation, denied access, hidden and ambiguous frames, nested viewers and Reader links; verify no unrelated body is returned and the live page is unchanged.
- [x] 2.2 Await capture under the existing submission guards in both collector entry points. Verify that a deferred capture, duplicate clicks and recovery after failure do not double-submit, and a passive popup check never requests frame content.

## 3. Verification and review

- [x] 3.1 Run applicable API generation, lint, typecheck, capture and workflow suites, `pnpm api -- test test/script/layerArchitecture.test.ts`, Extension tests, compile and build, and `openspec validate --all --strict`. Record results and any gaps in `validation.md`.
- [ ] 3.2 In an authorized test environment, exercise the original URL through the unpacked Extension and Add URL separately. Read each resulting snapshot independently, checking the requested document, text, headings, image origins, final paragraph and absence of the live viewer. Exercise an unresolved shell and an ordinary article. Distinguish real captures from fixtures and cached successes in `validation.md`.
- [x] 3.3 Review the final diff against `REVIEW.md`. Obtain the requested focused subagent review of naming, layer boundaries and minimal scope, then a `claude-opus-5.5` edge-case review of access, duplicate saves, failure handling and bounded acquisition. Resolve findings, rerun affected checks and record actual reviewer availability and results.
