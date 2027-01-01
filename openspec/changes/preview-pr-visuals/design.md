# Design

## Context

See [proposal](proposal.md) and the trial in [validation.md](validation.md). The closed-out attempt in [#984](https://github.com/slax-lab/slax-reader/pull/984) built a publisher and format module. Many of its review findings came from GitHub behavior that was guessed, not checked. This change writes new code from the recorded trial. It uses #984 only for its list of edge cases.

## Decisions

### 1. One managed region

Key visuals holds one region between `<!-- pr-visuals:start -->` and `<!-- pr-visuals:end -->`. The command owns only that region. Text outside it stays byte for byte. If the section has no region, the region is placed right after the `## Key visuals` heading and any template comment. Missing heading, a repeated or unpaired marker, or a marker outside the section stops the command.

### 2. Group markers

Each group starts with a hidden comment that carries its id, kind, the head commit it shows and the asset id for each role. The later check reads these markers instead of guessing from images. Ids are lower-case kebab words, at most 40 characters. Pure functions parse and render the format; they touch no network and no files.

### 3. Rendering

- `changed`: a two-column table, Before left and After right, with the caption above.
- `added` and `removed`: one image with its caption.
- `motion`: a recording URL alone on its line, so GitHub renders a player inside the region (the trial showed a bare attachment URL renders as `<video>`).

Captions name surface, state, theme, width and what changed, as the PR template asks. A caption field may not contain markup or a line break.

### 4. Manifest and file checks

The manifest is JSON next to the files. It holds one to three groups; more pass only with a non-empty `extraGroupsReason` string, matching the template's rule that more groups need a stated reason. Each file path must stay inside the manifest's directory. The type comes from the file's first bytes, not its name: PNG, JPEG, WebP or GIF for images, MP4 for recordings. Each file is at most 10 MB. A `changed` group needs two different files by content hash. Every error is listed at once, and nothing is read from GitHub until the manifest is valid.

### 5. Preview reads, never writes

After the manifest passes, the command reads the pull request with `gh api` and prints the new body region with placeholder URLs. It reports whether the region would be created or replaced, and which groups change. `--publish` exits with an error until `publish-pr-visuals` ships. The command has no code path that writes to GitHub.

### 6. Markdown the reader must not be fooled by

The region is found with the rules GitHub uses to render Markdown, so text that only looks like a marker is never taken for one. Fenced code (backtick or tilde, with the CommonMark rule that a backtick info string has no backtick), indented code and the lines of a multi-line HTML comment are inert: markers and headings there are examples. A marker is a line that starts with a `<!-- pr-visuals:` comment; a mention of the marker text in prose or inline code is ordinary text. A group marker is read through an own-property table, so a kind such as `constructor` is an error, not a crash.

`planBody` scans its own output before returning it. If the new body would not read back as exactly the planned region, it returns an error instead of a body. The publisher therefore never writes a body the reader refuses.

### 7. Edge cases taken from #984

Tests cover the #984 review finding that applies to this change: identical before and after files, including a copy under another name. Checks on what the region displays (for example an image that is not a GitHub attachment) belong to the later visual evidence check.
