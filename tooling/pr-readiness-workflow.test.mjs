import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resetNeeded } from './pr-readiness-reset.mjs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('the reset workflow can drop labels on forks without running pull request code', () => {
  const yml = read('.github/workflows/pr-review-readiness-reset.yml')
  assert.match(yml, /^on:\n  pull_request_target:\n    types: \[[^\]]*\bedited\b[^\]]*\]/m)
  assert.doesNotMatch(yml, /^  pull_request:/m)
  assert.match(yml, /ref: \$\{\{ github\.event\.repository\.default_branch \}\}/)
  assert.match(yml, /persist-credentials: false/)
  assert.doesNotMatch(yml, /head\.(ref|sha)/)
  assert.doesNotMatch(yml, /secrets\./)
  assert.match(yml, /pull-requests: write/)
  // Explicit permissions set every other scope to none; checkout needs this.
  assert.match(yml, /^  contents: read$/m)
  for (const label of ['review-ready', 'ready-for-human-review']) assert.ok(yml.includes(label))
})

test('the reset workflow delegates the edit decision to tested code', () => {
  const yml = read('.github/workflows/pr-review-readiness-reset.yml')
  assert.match(yml, /node tooling\/pr-readiness-reset\.mjs/)
})

test('the gate reads the readiness rule and may read visual check runs', () => {
  const yml = read('.github/workflows/pr-review-gate.yml')
  assert.match(yml, /READINESS_RULE: \$\{\{ vars\.READINESS_RULE \}\}/)
  assert.match(yml, /checks: read/)
  assert.doesNotMatch(yml, /READY_LABEL:/)
})

test('visual evidence concurrency is per job, so skipped comment runs cannot displace a pending run', () => {
  const yml = read('.github/workflows/pr-visual-evidence.yml')
  assert.doesNotMatch(yml, /^concurrency:/m)
  assert.match(yml, /^  assess:\n(?:    .*\n)*    concurrency:\n      group: pr-visual-evidence-/m)
  assert.match(yml, /^      cancel-in-progress: false$/m)
})

test('reset drops labels on every non-edit event and only on Key visuals edits', () => {
  const body = (s) => `## Change summary\nx\n\n## Key visuals\n\n${s}\n\n## Test plan\ny`
  for (const action of ['synchronize', 'reopened', 'ready_for_review', 'converted_to_draft', 'closed']) assert.equal(resetNeeded({ action }), true)
  assert.equal(resetNeeded({ action: 'edited', bodyChanged: false }), false)
  assert.equal(resetNeeded({ action: 'edited', bodyChanged: true, oldBody: body('img'), newBody: body('img').replace('y', 'z') }), false)
  assert.equal(resetNeeded({ action: 'edited', bodyChanged: true, oldBody: body('img'), newBody: body('gone') }), true)
})

test('the visual check workflow may read the gate status that readiness needs', () => {
  const yml = read('.github/workflows/pr-visual-evidence.yml')
  assert.match(yml, /^  statuses: read$/m)
  assert.match(yml, /^  checks: write$/m)
})

