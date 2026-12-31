# Validation — deliver-pr-visual-evidence

## 1. Fork transport trial (tasks 1.1–1.3)

Date: 2026-12-31. Result: **passed**.

### Authorization and setup

- The change requester approved the public trial on 2026-12-31 and arranged a contributor to run it. Target: `slax-lab/slax-reader`, a disposable Draft PR from an existing fork, synthetic media only, closed after recording.
- Fixtures came from `tooling/fork-visual-probe-fixtures.sh`: four flat colour-block PNGs and a 3-second silent `testsrc2` H.264 MP4. No product screenshots, accounts or personal data.
- Scripts: `tooling/fork-visual-probe.mjs` at `ee15a803`. All GitHub calls went through the contributor's own `gh` session; no credential was shared.

### Preconditions (read-only preflight, exit 0)

| Check | Observed |
| --- | --- |
| Upstream permission of the contributor | `READ` |
| Fork | `liubo-unnoo/slax-reader`, public, fork of `slax-lab/slax-reader` |
| Fork Issues | disabled |
| Contributor permission on the fork | `ADMIN` |

The same preflight run from a maintainer account (upstream `ADMIN`) refused to continue, as designed: the role was not simulated.

### Publication

[Draft PR #983](https://github.com/slax-lab/slax-reader/pull/983) from `liubo-unnoo:visual-probe` to `dev`. Its only diff is one blank line in `README.md`. The publish command ran once and exited 0.

The contributor's `gh` uploaded each file to `uploads.github.com/user-attachments/assets` with the fork's repository id, then wrote the canonical `github.com/user-attachments/assets/<id>` URLs into the upstream PR body.

### Read-back (checked independently by the maintainer after the contributor's report)

| Check | Result |
| --- | --- |
| Rendered PR body | 4 `<img>` elements and 1 `<video>` element carry the 5 uploaded asset ids |
| Anonymous fetch (no GitHub credentials) | all 5 assets HTTP 200; 4 `image/png`, 1 `video/mp4` |
| Content identity | the 4 downloaded PNGs match the generated fixtures by SHA-256; the MP4 is H.264, 640×360, 3.000 s, 72 frames (bytes differ because the contributor generated it locally) |
| Signed-out browser (contributor, Chrome) | all four images shown, Before left and After right in both groups; the video played inline to 3.00 s |
| Side effects | fork issue count 0 before and after, branch list and settings unchanged, Issues still disabled, no media in Git |

### Conclusion and limits

An author without upstream write access can deliver images and a playable recording inline in an upstream PR from an existing public fork with Issues disabled. No new repository, Issue, branch for media, setting change or manual upload was needed. Sections 2–6 may proceed.

- The upload endpoint is undocumented in the GitHub REST description; the adapter stays isolated (design decision 2).
- Asset lifetime after fork or account deletion was not tested; the text record remains the durable evidence.
- One contributor and one fork were exercised.

### Cleanup

The trial PR is closed without merging. Uploaded assets cannot be deleted through closure; they contain synthetic data only.
