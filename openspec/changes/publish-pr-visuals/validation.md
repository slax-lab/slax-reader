# Validation — publish-pr-visuals

The GitHub behavior this change depends on is recorded in the archived [preview-pr-visuals validation](../archive/2027-01-01-preview-pr-visuals/validation.md), section 1.

## 1. Implementation checks

Date: 2027-01-01.

### Requested outcome

An author with push access to `slax-lab/slax-reader` publishes key visuals into the managed region of a pull request with one command, and the command reports success only when a reviewer can see every group.

Result: **partial**. Verified in the sandbox repository, which has the same Actions and repository settings as `slax-lab/slax-reader`. The publish to a `slax-lab/slax-reader` pull request (task 3.3) is not done yet. Fork publishing is out of scope; the command refuses it.

### Commands

- `pnpm test:ci` → 203 tests, 203 pass. It includes `tooling/pr-visuals-publish.test.mjs`.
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
- The target repository is the sandbox, not `slax-lab/slax-reader`.
- Unit tests replace GitHub and the anonymous reader with a fake that reproduces the recorded shapes: canonical upload URL, `private-user-images` rendering, one 302 to the S3 media host.

### Verification gaps

**Publish to a `slax-lab/slax-reader` pull request (task 3.3).**
- Not verified: a real publish to a pull request in the production repository.
- Obstacle: it uploads public attachments that cannot be deleted and edits a pull request body in `slax-lab/slax-reader`, which the handoff rules reserve for the change requester's approval.
- Attempted: the same command, account type and template against the sandbox, whose settings match (validation of `preview-pr-visuals`, section 1).
- Asked: the change requester was told on 2027-01-01 that this step needs approval of this change's own draft pull request as the target; no answer yet.
- Closes it: after approval, one `--publish` to this change's draft pull request, recorded here.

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

### Package versions

Root tooling and documentation only: no CLI, Extension or Mobile logic, shipped asset, dependency or package output changes.