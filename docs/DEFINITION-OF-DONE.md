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
  states the exemption.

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
- Publish key visuals with `pnpm pr:visuals` (see UI-visible evidence below) and upload other
  screenshots and recordings with `gh --attach` (requires gh v2.99.0+); never commit media to
  git. The text record must stand alone without the media — the automated review
  evaluates text only, and attachment links rot.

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
- An author who can push to this repository publishes the groups with
  `pnpm pr:visuals --pr <n> --manifest <file.json> --publish`. The manifest lists each group's id,
  kind (`changed`, `added`, `removed`, `motion`), caption fields and local files; run it without
  `--publish` first to preview. The command replaces only the managed region of Key visuals and
  succeeds only after every group renders and every file loads for an anonymous reader; on
  failure, do not request review and rerun it. It never requests review. An author without push
  access states in Key visuals that fork publishing is not supported yet; the captions and the
  Test plan still stand alone.

  Example manifest, with paths relative to the manifest file (kinds: `changed` needs `before` and
  `after`, `added` needs `after`, `removed` needs `before`, `motion` needs `recording`; more than
  three groups need `extraGroupsReason`; `caption.beforeSource` names a before image that is not
  from the target branch):

  ```json
  {
    "groups": [
      {
        "id": "inbox-empty",
        "kind": "changed",
        "caption": { "surface": "Inbox", "state": "empty", "theme": "light", "width": "1280px", "change": "Adds an empty state." },
        "files": { "before": "before.png", "after": "after.png" }
      },
      {
        "id": "card-drag",
        "kind": "motion",
        "caption": { "surface": "Inbox card", "state": "dragging", "theme": "dark", "width": "390px", "change": "Watch the card follow the pointer." },
        "files": { "recording": "drag.mp4" }
      }
    ]
  }
  ```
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
