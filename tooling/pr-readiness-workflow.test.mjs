import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

test('one workflow writes the readiness label, from default-branch code only', () => {
  const yml = read('.github/workflows/pr-readiness.yml')
  assert.match(yml, /^  pull_request_target:\n    types: \[opened, synchronize, reopened, ready_for_review, converted_to_draft, closed\]$/m)
  assert.match(yml, /^  workflow_dispatch:\n    inputs:\n      pr:/m)
  assert.doesNotMatch(yml, /^  pull_request:/m)
  assert.doesNotMatch(yml, /secrets\./)
  assert.match(yml, /ref: \$\{\{ github\.event\.repository\.default_branch \}\}/)
  assert.match(yml, /group: pr-readiness-\$\{\{ github\.event\.pull_request\.number \|\| inputs\.pr \}\}\n      cancel-in-progress: false/)
  assert.match(yml, /READINESS_RULE: \$\{\{ vars\.READINESS_RULE \}\}/)
  assert.match(yml, /run: node tooling\/pr-readiness\.mjs/)
  assert.equal(existsSync(new URL('../.github/workflows/pr-review-readiness-reset.yml', import.meta.url)), false)
})

test('no other workflow or reporter can write a label', () => {
  for (const file of ['pr-review-gate.yml', 'pr-visual-evidence.yml', 'pr-review-gate-watchdog.yml']) {
    const yml = read(`.github/workflows/${file}`)
    assert.doesNotMatch(yml, /pull-requests: write|issues: write/, file)
    assert.match(yml, /actions: write/, file)
  }
  for (const file of ['tooling/pr-review-gate.mjs', 'tooling/pr-visual-evidence.mjs']) {
    assert.doesNotMatch(read(file), /\/labels/, file)
  }
})

test('body edits reach readiness only through the visual check', () => {
  const readiness = read('.github/workflows/pr-readiness.yml')
  assert.doesNotMatch(readiness, /\bedited\b(?=[^\n]*\])/)
  const visual = read('.github/workflows/pr-visual-evidence.yml')
  assert.match(visual, /types: \[[^\]]*\bedited\b[^\]]*\]/)
})


test('the gate leaves the label to the readiness workflow', () => {
  const yml = read('.github/workflows/pr-review-gate.yml')
  assert.doesNotMatch(yml, /READINESS_RULE/)
  assert.doesNotMatch(yml, /READY_LABEL:/)
})

test('visual evidence concurrency is per job, so skipped comment runs cannot displace a pending run', () => {
  const yml = read('.github/workflows/pr-visual-evidence.yml')
  assert.doesNotMatch(yml, /^concurrency:/m)
  assert.match(yml, /^  assess:\n(?:    .*\n)*    concurrency:\n      group: pr-visual-evidence-/m)
  assert.match(yml, /^      cancel-in-progress: false$/m)
})


test('the readiness workflow may read both results it decides from', () => {
  const yml = read('.github/workflows/pr-readiness.yml')
  assert.match(yml, /^  statuses: read$/m)
  assert.match(yml, /^  checks: read$/m)
})

test('fork pushes never start an automatic review; /review is a one-off comment trigger', () => {
  const auto = read('.github/workflows/pr-review.lock.yml')
  // Every pull_request activation requires the head to live in this repository,
  // so a later push to a fork pull request starts nothing on its own.
  assert.match(auto, /github\.event_name != 'pull_request' \|\| github\.event\.pull_request\.head\.repo\.id == github\.repository_id/)
  const command = read('.github/workflows/pr-review-command.lock.yml')
  // The on-demand workflow fires on the comment itself, not on later pushes.
  assert.match(command, /^  issue_comment:\n    types:\n      - created\n      - edited$/m)
  assert.doesNotMatch(command, /^  pull_request:\n    types:\n(?:      - .*\n)*      - synchronize$/m)
  assert.match(command, /GH_AW_REQUIRED_ROLES: "admin,maintainer,write"/)
})

test('the visual-evidence watchdog job runs only default-branch code', () => {
  const yml = read('.github/workflows/pr-review-gate-watchdog.yml')
  const job = yml.slice(yml.indexOf('\n  visual-evidence:'))
  assert.match(job, /uses: actions\/checkout@v4\n        with:\n          ref: \$\{\{ github\.event\.repository\.default_branch \}\}\n          persist-credentials: false/)
})
