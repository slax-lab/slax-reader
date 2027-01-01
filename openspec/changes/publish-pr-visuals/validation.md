# Validation — publish-pr-visuals

The GitHub behavior this change depends on is recorded in the archived [preview-pr-visuals validation](../archive/2027-01-01-preview-pr-visuals/validation.md), section 1.

## 1. Implementation checks

Date: 2027-01-01.

### Requested outcome

An author with push access to `slax-lab/slax-reader` publishes key visuals into the managed region of a pull request with one command, and the command reports success only when a reviewer can see every group.

Result: **verified** for authors with push access: in the sandbox, and once on this change's own pull request in `slax-lab/slax-reader` (section 2). Fork publishing is out of scope; the command refuses it.

### Commands

- `pnpm test:ci` → 204 tests, 204 pass. It includes `tooling/pr-visuals-publish.test.mjs`.
- `pnpm api -- test test/script/rootCommands.test.ts` → 8 pass.
- `pnpm exec openspec validate --all --strict` → 234 passed, 0 failed (on `dev` after #1001).
- `git diff --check` → clean.

### Running-environment exercise

Real `gh` sessions, sandbox [slax-lab/pr-automation-sandbox](https://github.com/slax-lab/pr-automation-sandbox), synthetic media (two 64×64 PNGs and a 2-second H.264 MP4), [draft PR #5](https://github.com/slax-lab/pr-automation-sandbox/pull/5) opened with the repository's PR template.

| Step | Result |
| --- | --- |
| First publish by the maintainer account | exit 0 in 15 s; 3 uploads to the upstream repository id; `region: create`; status `published` |
| Body after publish | the text before and after the region is a prefix and a suffix of the earlier body; the region sits between `## Key visuals` and `## OpenSpec change`; no attachment link outside the region; the author's text is kept; the recording URL is on its own line inside the region |
| Rendered HTML | two `<img>` and one `<video>` on `private-user-images.githubusercontent.com` |
| Anonymous read of the three attachment URLs | 200 `image/png`, 200 `image/png`, 200 `video/mp4` |
| Rerun with the same files | `region: replace`, 0 uploads, 3 reused, both groups `replace`, `published` |
| Manifest with one group | the other group reported `remove`; one group marker left in the body; 0 uploads |
| Manifest with both groups again | `drag` reported `add`, 0 uploads, 3 reused; anonymous reads 200 |
| Outsider account (no push access) against [#4](https://github.com/slax-lab/pr-automation-sandbox/pull/4) | `refused`: fork publishing is not supported yet; no upload |
| Unknown repository | `pr:visuals failed: gh failed: gh: Not Found (HTTP 404)` |
| Preview without `--publish` after publishing | `region: replace`; `updated_at` unchanged |
| Upload state | one file per pull request under `~/.cache/slax-reader/pr-visuals/`, outside Git |

The first live attempt found a bug the unit tests missed: the gh-backed dependencies lacked `readPull`, so publish threw before any upload. It was fixed. Tests now check that the real dependencies and the test fake provide every function `publish()` calls, and pin the exact `gh` arguments of each call.

### Substituted dependencies

- Media files are synthetic.
- Most runs target the sandbox; one targets `slax-lab/slax-reader` (section 2).
- Unit tests replace GitHub and the anonymous reader with a fake that reproduces the recorded shapes: canonical upload URL, `private-user-images` rendering, one 302 to the S3 media host.

### Verification gaps

**Read-back failure paths against real GitHub.**
- Not verified: a delayed 404 beyond the retry window, a redirect to another host, a non-media response and a content mismatch, served by GitHub itself.
- Obstacle: GitHub cannot be made to produce these responses on demand.
- Attempted: one real delayed 404 of about 20 s was observed in the trial and is inside the 60 s window; each failure path runs in unit tests against the recorded response shapes.
- Closes it: an occurrence in real use, reported by the command with its group and role.

### Local pre-push review (task 3.4)

An independent reviewer agent ran the three `REVIEW.md` passes on the uncommitted diff, read-only.

| Finding | Pass | Class | Resolution |
| --- | --- | --- | --- |
| Task 0.1 was ticked before `preview-pr-visuals` was archived, and the delta did not modify the preview requirement, whose "Publishing is not available yet" scenario would contradict publishing in the living spec | Compliance | Important | The delta now modifies that requirement; OpenSpec refuses to drop a scenario from a MODIFIED block, so the scenario keeps its name and now states that `--publish` publishes. Task 0.1 closed after #1001 merged and this branch moved onto it; links point to the archived trial record |
| The requested outcome was marked verified on the sandbox, commands were missing, and the gaps lacked attempt and closing condition | Compliance | Important | Outcome marked partial; all commands recorded; both gaps complete |
| gh's failure reason was dropped | Bugs | Nit | `sanitize` keeps gh's reason line; test and live check added |
| A state file with `assets: null` crashed | Bugs | Nit | Ignored like a missing file; test added |
| Tests did not pin the real `gh` arguments | Bugs | Nit | Test with a fake `exec` pins every call |
| Design said "size" where the code checks SHA-256; the spec said only verified uploads are reused | Compliance | Nit | Design and spec aligned with the code |
| Removed groups were not reported | Bugs | Nit | The report lists `add`, `replace` and `remove`; test and live check added |

## 2. Publish to slax-reader (task 3.3)

Date: 2027-01-01. The change requester approved one publish of synthetic media to this change's draft pull request on 2027-01-01.

| Check | Result |
| --- | --- |
| Target | [#1002](https://github.com/slax-lab/slax-reader/pull/1002), draft, head `6ff5909e`, body from the PR template with an empty managed region |
| Preview first | `region: replace`, no write |
| `pnpm pr:visuals --pr 1002 --manifest visuals.json --publish` | exit 0 in 17 s; 3 uploads; groups `probe-colour` and `probe-motion` `add`; status `published` |
| Body, read separately with `gh pr view` | the text before and after the region is byte-identical to the body before publishing; 2 group markers |
| Rendered HTML, read separately | two `<img>` and one `<video>` on `private-user-images.githubusercontent.com` |
| Anonymous `curl -L` of each attachment URL | 200 `image/png`, 200 `image/png`, 200 `video/mp4` |
| Side effects | still a draft; 0 review requests |

The media are the synthetic fixtures used in the sandbox: a red and a green 64×64 block and a 2-second test pattern. The uploaded attachments cannot be deleted; they hold no product or personal data.

### Package versions

Root tooling and documentation only: no CLI, Extension or Mobile logic, shipped asset, dependency or package output changes.

## 3. Automated PR review, round 1

[PR Review run 53104172567](https://github.com/slax-lab/slax-reader/actions/runs/53104172567) on head `7d33bad`: no Important findings; `PR review gate` passed.

| Finding | Pass | Class | Resolution |
| --- | --- | --- | --- |
| The scenario "Publishing is not available yet" contradicted its THEN | Compliance | Nit | OpenSpec refuses to drop or rename a scenario in a MODIFIED block, so the name stays; the THEN now states directly that publishing is available. "Preview makes no writes" was already scoped to runs without `--publish` |
| The read after the body edit was unguarded | Bugs | Nit | It now fails as stage `read-back` with "Do not request review"; `sanitize` keeps gh's reason after a caller's prefix; tests added |
| No manifest example for authors | Compliance | Nit | `docs/DEFINITION-OF-DONE.md` has an example; it passes `validateManifest` |
| Files lost their final newline | Style | Nit | Every changed file ends with a newline |

## 4. Automated PR review, round 2

[PR Review](https://github.com/slax-lab/slax-reader/pull/1002) on head `e532043`: no Important findings; `PR review gate` passed.

| Finding | Pass | Class | Resolution |
| --- | --- | --- | --- |
| Read-back does not compare the head after the edit | Bugs | Nit | Not changed. A commit after the edit leaves the markers naming the head they were published for, which is true; whether visuals still match a newer head is the later visual evidence check's job, and the author republishes after a push that changes what a group shows (`docs/DEFINITION-OF-DONE.md`). Answered on the pull request |
| The byte-preservation unit test collapsed blank lines | Bugs | Nit | The test compares the prefix and suffix byte for byte |
| The scenario title contradicts its THEN | Compliance | Nit | OpenSpec keeps the title in a MODIFIED block; renaming it is a follow-up after archive, when the requirement can be edited directly |

## 5. Automated PR review, round 3

Head `77c3524`: no Important findings; `PR review gate` passed.

| Finding | Pass | Class | Resolution |
| --- | --- | --- | --- |
| The usage message omitted `--publish` | Bugs | Nit | Added |
| The upload-failure rerun test aliased the store it then copied into | Bugs | Nit | The rerun uses a fresh fake; only the local upload state carries the finished upload |
| The publish report left out each group's kind, unlike preview | Bugs | Nit | Both modes report `{ id, kind, change }` |
| The role-to-media map was defined twice | Bugs | Nit | One owner, `ROLE_MEDIA` in `tooling/pr-visuals-format.mjs` |
| `validation.md` ended with a blank line | Style | Nit | Trimmed; `git diff --check origin/dev` clean |

## 6. Automated PR review, round 4

Head `eb4e76c`: no Important findings; `PR review gate` passed.

| Finding | Pass | Class | Resolution |
| --- | --- | --- | --- |
| A transient 5xx or 429 during read-back failed without using the retry window | Bugs | Nit | 429 and 5xx are retried like a missing asset; other statuses still fail at once; test added |
| The re-read before the edit was unguarded | Bugs | Nit | It fails as stage `reread` with "The body was not edited"; test added |

