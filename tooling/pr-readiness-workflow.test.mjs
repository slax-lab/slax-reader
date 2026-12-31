import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('the reset workflow can drop labels on forks without running pull request code', () => {
  const yml = read('.github/workflows/pr-review-readiness-reset.yml')
  assert.match(yml, /^on:\n  pull_request_target:\n    types: \[[^\]]*\bedited\b[^\]]*\]/m)
  assert.doesNotMatch(yml, /^  pull_request:/m)
  assert.doesNotMatch(yml, /actions\/checkout/)
  assert.doesNotMatch(yml, /secrets\./)
  assert.match(yml, /pull-requests: write/)
  for (const label of ['review-ready', 'ready-for-human-review']) assert.ok(yml.includes(label))
})

test('the reset workflow keeps labels when an edit does not touch the body', () => {
  const yml = read('.github/workflows/pr-review-readiness-reset.yml')
  assert.match(yml, /github\.event\.changes\.body != null/)
})

test('the gate reads the readiness rule and may read visual check runs', () => {
  const yml = read('.github/workflows/pr-review-gate.yml')
  assert.match(yml, /READINESS_RULE: \$\{\{ vars\.READINESS_RULE \}\}/)
  assert.match(yml, /checks: read/)
  assert.doesNotMatch(yml, /READY_LABEL:/)
})
