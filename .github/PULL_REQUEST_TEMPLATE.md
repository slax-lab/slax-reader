## Change summary

<!-- What does this PR change, and why? -->

## Key visuals

<!-- 1–3 visual groups for a change that alters what a user sees, so a reviewer meets the change before the evidence trail: a surface that already ships gets a before/after pair as one group, a new surface gets after only, and a removed surface before only, all in the same state, theme, and width and captioned with the surface, state, theme, width, and what changed. A motion-only change — transition, drag, or scroll-linked behavior a still cannot show — gets a short recording as its group, and its caption names what to watch. More groups only when the change spans independent surfaces, with the reason stated. The complete state/theme/width evidence stays in the Test plan; these groups present it and neither extend nor replace it. Publish with `pnpm pr:visuals` (it uploads to this repository when you can write here, otherwise to your existing public fork, and verifies the rendered result); never commit media; the captions must stand alone without the images. User-visible text changes, typos included, still need a group. Any change under `apps/web`, `apps/extension` or `apps/mobile` needs groups by default; write "n/a" followed by a specific reason only when nothing a user sees changes. An upload failure is not "n/a": keep the pull request in draft and ask a maintainer. The `PR visual evidence` check fails, saying "Not ready for review", until the groups are delivered or a maintainer waives them. A later push that changes what a group shows replaces that group here. -->

## OpenSpec change

<!-- Behavior changes: the change id from openspec/changes/<id>. Refactors, docs, and tooling: write "n/a". -->

OpenSpec: 

## Linked issue

<!-- e.g. Closes #123 -->

## Test plan

<!-- Evidence is required (see `docs/DEFINITION-OF-DONE.md`): commands run and their results; the scenarios exercised in a running environment, derived from the change's WHEN/THEN scenarios plus the app's smoke flows; each verification gap with what was not verified, the blocking obstacle, what was attempted, and what would close it — a gap is only for verification the author cannot perform under current authorization, never for time, effort, setup the author can do, test coverage, or hands-on acceptance (see `docs/DEFINITION-OF-DONE.md`). Link openspec/changes/<change-id>/validation.md when details live there. Publish screenshots/recordings with `pnpm pr:visuals` — never commit them; the text here must stand alone without media. UI-visible changes: record the pre-PR human hands-on acceptance (who, when, what was adjusted). Documentation-, comment-, and typo-scale changes: write "n/a" with the reason. Refactors: state the diff-derived smoke verification (the diff's touched surface, any related living specs, and the app's documented smoke flows). -->

<!-- Behavior changes: state the requested outcome (from the user request and reported input) and mark it verified, partial, or unverified; name the dependencies that were substituted. A gap declared for a blocking obstacle keeps the change reviewable; it does not prove the outcome. -->

## Checklist

- [ ] Behavior exercised in a running environment and evidence recorded per the Test plan above (or exemption stated with its reason)
- [ ] No new secrets or environment variables added
- [ ] Documentation updated
- [ ] Agent rules/permissions changes (if any) were made in `.rulesync/` and regenerated with `pnpm agent:sync`; change generated outputs only through their generators
- [ ] Read `REVIEW.md` — this PR is written to its Bugs/Security/Compliance passes and its Important-vs-Nit calibration
- [ ] Every Important finding from an earlier review round on this PR is fixed or explicitly answered
