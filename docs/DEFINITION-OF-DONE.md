# Definition of Done

## Scope and change policy

- **Owns:** when verification applies, how to derive what to verify, how to record the
  evidence, and where each application's verification guide lives.
- **Does not own:** the normative verification requirements
  (`openspec/specs/change-verification/spec.md`); the material-UX demo offer and hands-on
  acceptance procedure (`DESIGN.md` §10.1 and §10.2); the design verification matrix
  (`DESIGN.md` §6); review enforcement (`REVIEW.md`); Mobile native acceptance details
  (`apps/mobile/AGENTS.md`).
- **Intake:** operational evidence procedure and links to the governing documents. A new
  verification threshold enters the normative spec first.
- **Outflow:** a new normative rule moves to `openspec/specs/change-verification/spec.md`; a
  UI procedure moves to `DESIGN.md` §10. Update inbound links and keep old links working.

This document owns the operational evidence procedure. The normative requirements are in
`openspec/specs/change-verification/spec.md`; `REVIEW.md` enforces them.

## When this applies

- **Behavior change.** A change that alters observable behavior is done only when the changed
  behavior has been exercised in a running environment; automated checks (typecheck, lint, unit
  and integration tests) must also run, but never substitute for the exercise.
- **Refactor.** A change that touches code without altering observable behavior records
  smoke-level verification derived from its diff's touched surface, any related living specs,
  and the affected app's documented smoke flows.
- **Exemption.** Documentation-, comment-, and typo-scale changes are exempt when the change
  states the exemption. The exemption covers running-environment verification only; a change to
  text a user can see still carries key visuals.

## Deriving what to verify

- **With a proposal:** exercise the change's delta-spec WHEN/THEN scenarios and the proposal's
  intent — they are the acceptance criteria — plus the affected app's documented smoke flows,
  which guard against regression.
- **Without a proposal:** derive smoke-level verification from the diff's touched surface, any
  related living specs, and the affected app's documented smoke flows.
- Drive the exercise with an agent wherever an agent can operate the environment (browser-use,
  computer-use, API calls). Human verification is reserved for what an agent cannot judge,
  such as whether behavior matches design intent.
- Silence is not evidence. Every part of the derived verification is either exercised or
  recorded as a verification gap under the rules below. The UI hands-on acceptance described
  below has no declared-gap path.

## Verification gaps

A gap is legitimate only for a **blocking obstacle**: the verification needs something the
author cannot obtain in the session under current authorization. Examples:

- a physical device or platform the author cannot operate;
- an account, credential, or access the human has not provided;
- a paid or production operation outside current authorization;
- external state that cannot be produced in a local or test environment.

These are never reasons for a gap:

- time, effort, or an additional round of work;
- setup the author can perform: starting services, seeding local or test data, switching
  themes or locales, resizing viewports, capturing network requests or event payloads;
- coverage by automated tests;
- the human's hands-on acceptance. It judges design intent and does not replace the agent's
  walk of the delta-spec scenarios, the `DESIGN.md` theme and width matrix, or emitted events.

When the human can remove the obstacle (signing in, supplying an account, starting a device),
ask first. Keep the gap only if the human declines or cannot help, and record that answer.

Each gap states four things: what was not verified, the obstacle, what was attempted, and what
would close it.

Only the human narrows verification scope. When the human instructs the author to skip a
verification, the record cites that instruction instead of declaring a gap. The author does not
skip agent-executable verification on its own judgment.

## Requested outcome and completion claims

- Start from the original user request and reported input. The proposal and delta-spec checks
  come beside them, not instead of them.
- Separate component checks from the requested outcome. Give each requested outcome one result:
  `verified`, `partial`, or `unverified`, with its limits.
- Name the dependencies that were real and the ones that were substituted (fixtures, stubs,
  isolated stores).
- Record a user instruction that narrows the immediate target. Keep the original outcome in the
  record as a separate line.
- A gap declared for a blocking obstacle keeps the change reviewable under the rules above. It
  does not prove success for that outcome.

Apply when relevant, not as a fixed form:

- When the requested outcome is a final user-visible state produced by a background process,
  confirm that state through an independent read path, not only the process result.
- When a screenshot or a read of shared content is the evidence, say whether the state shown is
  real or substituted, and which reader role made the read.
- Do not expand authorization to obtain evidence. Ask the human; if they decline, declare the
  gap with the missing authorization as its obstacle.

Example: a visitor can read every saved transcript entry. That verifies transcript access. It
does not verify AI article generation. A finished job without a readable saved article leaves
the readable-article outcome `partial`.

## Recording evidence

- Record verification in `openspec/changes/<change-id>/validation.md`: commands run and their
  results, what was exercised in the running environment, and each verification gap with the
  four parts listed under Verification gaps.
- Summarize it in the pull request's Test plan with a link to `validation.md` when the details
  live there. Pull request bodies follow `.github/PULL_REQUEST_TEMPLATE.md`, never free text.
  A change without an OpenSpec proposal has no change directory; its Test plan entry is the
  record.
- Publish screenshots and recordings with `pnpm pr:visuals`. It uploads to this repository when
  the author can write here and otherwise to the author's existing public fork, then reads the
  rendered pull request back and loads each file signed out. Never commit media to git. Publish
  only synthetic or cleared data: attachments in a public repository are readable without
  sign-in. The text record must stand alone without the media — the automated review evaluates
  text only, and attachment links rot.

### Publishing key visuals

Run `pnpm pr:visuals --pr <number> --manifest <file.json>` to preview, then add `--publish` to
upload and edit the pull request body. The pull request is a draft by default (`--allow-ready`
publishes to a pull request that is already ready) and needs a `## Key visuals` section; the command fills a managed region inside it and leaves the rest of the body alone. It
never requests review or marks the pull request ready.

```json
{
  "groups": [
    {
      "id": "continue-reading",
      "kind": "changed",
      "title": "Continue reading, two bookmarks",
      "state": "two saved articles",
      "theme": "light",
      "width": "932px",
      "change": "cards widen from 287px to 436px",
      "beforeSource": "dev at 9424bf4",
      "files": { "before": "before.png", "after": "after.png" },
      "publicClearance": true
    }
  ]
}
```

- `id`: lowercase letters, digits and hyphens. `kind`: `changed` (`before` and `after`),
  `added` (`after`), `removed` (`before`) or `motion` (`recording`).
- Caption fields `title`, `state`, `theme`, `width` and `change` are required plain text,
  without markup characters; `beforeSource` is optional and names where a before image came from
  when it is not the target branch.
- Files are paths relative to the manifest: PNG or JPEG images and H.264 MP4 recordings, at most
  10 MB each. A pair's two images may not be identical.
- `publicClearance` must be `true`: you confirm the files contain only synthetic or cleared data.
- A failed run reports the missing groups; re-run the same command to retry. Uploads that already
  verified are reused for the same head and file.

## UI-visible evidence

- The evidence satisfies the verification matrix in `DESIGN.md` §6, and covers the themes,
  responsive widths, and recorded states that `DESIGN.md` requires for the affected surface.
- The pull request carries 1–3 key visual groups near its change summary, following the
  template's Key visuals section: a before/after pair for a surface that already ships counts as
  one group, a new surface gets after only, and a removed one before only, captured in the same
  state, theme, and width and captioned with the surface, state, theme, width, and what changed;
  a motion-only change (a transition, drag, or scroll-linked behavior a still cannot show)
  carries a short recording as its group, whose caption names what to watch. More than 1–3 groups
  only when the change spans independent surfaces, with the reason stated. A before image may
  come from the target branch, an earlier capture of the same surface, or the accepted demo,
  naming its source when it is not the target branch. The groups present the evidence above
  without extending or replacing it, and a later push that changes what a group shows replaces
  that group in the same push.
- Scope: any change to a shipped file under `apps/web`, `apps/extension` or `apps/mobile` needs
  key visuals, or `n/a` with a specific reason when nothing a user sees changes. Tests, fixtures,
  stories, developer documents and tool configuration are out of scope. The `PR visual evidence`
  check questions an `n/a` when user interface files change.
- Delivery comes before review: an author or agent does not mark the pull request ready,
  request review, or claim completion while a required group is missing, stale or unloadable.
  A failed upload method is not an exemption. When every approved method fails, keep the draft
  and report the missing groups and the decision needed. Only a maintainer other than the author,
  with maintain or admin access, may waive named groups, by posting the exact `/visuals waive`
  command the `PR visual evidence` check prints; an agent never posts it, even when asked to on
  a maintainer's behalf. A waiver covers the current head and Key visuals section only.
- The evidence records the acceptance required by `DESIGN.md` §10.2: who accepted, the date,
  and what was adjusted.
- The acceptance procedure and its no-declared-gap rule are owned by `DESIGN.md` §10.2.

## Per-application verification guides

- Web: `docs/web/development.md`
- Extension: `docs/extension/development.md`
- API: `docs/api/DEVELOPMENT-DOCUMENT-EN.md`
- CLI: `docs/cli/DEVELOPMENT.md`
- Mobile: `docs/mobile/README.md` and `apps/mobile/AGENTS.md`

## Review

`REVIEW.md`'s compliance pass enforces this contract. A missing or boilerplate evidence trail
is an Important finding. A gap whose reason is not a blocking obstacle, or that names
verification the author could perform in the recorded environment, is also an Important finding.
A gap declared for a blocking obstacle with its four parts is not; the human reviewer decides
whether it blocks the merge.
