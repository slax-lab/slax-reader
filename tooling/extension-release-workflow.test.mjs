import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { selectScopes } from './ci-scope.mjs'

const require = createRequire(import.meta.url)
const { load } = createRequire(require.resolve('rulesync'))('js-yaml')
const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const workflow = load(read('.github/workflows/extension-release.yml'))

test('release uses complete branch pushes, immutable checkouts and non-canceling branch queues', () => {
  assert.deepEqual(workflow.on, { push: { branches: ['dev', 'beta', 'main'] } })
  assert.deepEqual(workflow.permissions, { contents: 'read' })
  assert.deepEqual(workflow.concurrency, { group: 'extension-release-${{ github.ref }}', 'cancel-in-progress': false, queue: 'max' })
  assert.equal(workflow.jobs.detect.if, "github.repository == 'slax-lab/slax-reader'")
  assert.equal(workflow.jobs.build.if, "needs.detect.outputs.eligible == 'true'")
  assert.equal(workflow.jobs.build.environment, '${{ github.ref_name }}')
  for (const job of Object.values(workflow.jobs)) {
    const checkout = job.steps.find(step => step.uses?.startsWith('actions/checkout@'))
    assert.deepEqual(checkout.with, { ref: '${{ github.sha }}', 'fetch-depth': 0, 'persist-credentials': false })
    assert.equal(job.steps.find(step => step.uses?.startsWith('actions/setup-node@')).with['node-version'], '24.15.0')
  }
})

test('build has public inputs and no write token; only verified distribution can write releases', () => {
  const { detect, build, publish } = workflow.jobs
  assert.deepEqual(detect.permissions, { contents: 'read', 'pull-requests': 'read' })
  assert.equal(build.permissions, undefined)
  assert.deepEqual(publish.permissions, { contents: 'write', 'pull-requests': 'read' })
  assert.deepEqual(build.steps.find(step => step.run?.includes(' prepare ')).env, { WEB_BUILD_CONFIG: '${{ vars.WEB_BUILD_CONFIG }}', EXTENSION_BUILD_CONFIG: '${{ vars.EXTENSION_BUILD_CONFIG }}' })
  assert.ok(build.steps.some(step => step.run === 'pnpm install --frozen-lockfile'))
  assert.ok(build.steps.some(step => step.run?.includes(' verify ')))
  assert.ok(!JSON.stringify(build).includes('GH_TOKEN'))
  const { 'store-draft': store, 'store-check': check, ...otherJobs } = workflow.jobs
  assert.ok(store && check)
  assert.doesNotMatch(JSON.stringify(otherJobs), /id-token|CWS_(ACCESS|PUBLISHER|WORKLOAD|SERVICE)|google-github-actions|chrome-web-store|extension-release-store/)
  assert.doesNotMatch(JSON.stringify(workflow), /secrets\.|npm publish|chrome-webstore|edge-addons/)
  const upload = build.steps.find(step => step.uses?.startsWith('actions/upload-artifact@'))
  assert.equal(upload.with.name, 'extension-release-${{ github.sha }}-${{ github.ref_name }}-${{ github.run_attempt }}')
  const download = publish.steps.find(step => step.uses?.startsWith('actions/download-artifact@'))
  assert.equal(download.with['artifact-ids'], '${{ needs.build.outputs.artifact_id }}')
  assert.equal(download.with.name, undefined)
  assert.equal(build.outputs.artifact_id, '${{ steps.release_artifact.outputs.artifact-id }}')
  assert.ok(!publish.steps.some(step => step.run?.includes('install')))
  assert.equal(publish.steps.at(-1).env.GH_TOKEN, '${{ github.token }}')
})

const store = workflow.jobs['store-draft']
const config = store.steps.find(step => step.id === 'store_config')
const verify = store.steps.find(step => step.run?.includes('extension-release-store.mjs verify '))
const auth = store.steps.find(step => step.id === 'auth')
const upload = store.steps.find(step => step.run?.includes('extension-release-store.mjs upload '))
const recovery = store.steps.find(step => step.if?.includes('failure()'))

test('only opted-in main pushes with both successful dependencies can reach the store', () => {
  assert.deepEqual(store.needs, ['build', 'publish'])
  const gate = Function('github', 'vars', 'needs', `return (${store.if})`)
  const eligible = ({ repo = 'slax-lab/slax-reader', event = 'push', ref = 'refs/heads/main', enabled = 'true', check = '', build = 'success', publish = 'success' } = {}) =>
    gate({ repository: repo, event_name: event, ref }, { CWS_DRAFT_UPLOAD_ENABLED: enabled, CWS_CONNECTION_CHECK_ENABLED: check }, { build: { result: build }, publish: { result: publish } })
  assert.equal(eligible(), true)
  assert.equal(eligible({ check: 'false' }), true)
  for (const check of ['true', 'invalid']) assert.equal(eligible({ check }), false)
  for (const inputs of [{ repo: 'fork/slax-reader' }, { event: 'pull_request' }, { ref: 'refs/heads/dev' }, { ref: 'refs/heads/beta' }, { ref: 'refs/tags/main' }, { enabled: '' }, { enabled: 'false' }]) {
    assert.equal(eligible(inputs), false, JSON.stringify(inputs))
  }
  for (const result of ['failure', 'skipped', 'cancelled']) {
    assert.equal(eligible({ build: result }), false)
    assert.equal(eligible({ publish: result }), false)
  }
})

test('connection check requires positive merge proof and explicit mutually exclusive switches', () => {
  const check = workflow.jobs['store-check']
  assert.equal(check.needs, 'detect')
  assert.equal(workflow.jobs.detect.outputs.check_store, '${{ steps.release.outputs.check_store }}')
  const gate = Function('github', 'vars', 'needs', `return (${check.if})`)
  const allowed = (overrides = {}, uploadFlag = 'false', checkFlag = 'true', proof = 'true') => gate(
    { repository: 'slax-lab/slax-reader', event_name: 'push', ref: 'refs/heads/main', run_attempt: '1', ...overrides },
    { CWS_CONNECTION_CHECK_ENABLED: checkFlag, CWS_DRAFT_UPLOAD_ENABLED: uploadFlag }, { detect: { outputs: { check_store: proof } } })
  assert.equal(allowed(), true)
  for (const context of [{ repository: 'fork/repo' }, { ref: 'refs/heads/beta' }, { ref: 'refs/heads/dev' }, { event_name: 'workflow_dispatch' }, { run_attempt: '2' }]) assert.equal(allowed(context), false)
  for (const args of [['true'], [''], ['invalid'], ['false', ''], ['false', 'false'], ['false', 'true', '']]) assert.equal(allowed({}, ...args), false)
})

test('connection check is isolated from artifacts and uses only the read-only scope', () => {
  const check = workflow.jobs['store-check']
  assert.equal(check.environment, 'chrome-web-store')
  assert.deepEqual(check.permissions, { contents: 'read', 'id-token': 'write' })
  assert.equal(check.steps.length, 6)
  const [, , setup, login, status, failure] = check.steps
  assert.equal(setup.run, config.run)
  assert.deepEqual(setup.env, config.env)
  assert.equal(login.uses, auth.uses)
  assert.deepEqual(login.with, { ...auth.with, access_token_lifetime: '300s', access_token_scopes: 'https://www.googleapis.com/auth/chromewebstore.readonly' })
  assert.equal(status.run, 'node tooling/extension-release-store.mjs check')
  assert.deepEqual(status.env, upload.env)
  assert.match(failure.if, /failure\(\)/)
  assert.doesNotMatch(JSON.stringify(check.steps), /download-artifact|:upload|\.mjs upload|pnpm install/)
})

test('store verifies the original artifact before isolated, short-lived authentication and never authenticates on reruns', () => {
  assert.equal(store.environment, 'chrome-web-store')
  assert.deepEqual(store.permissions, { contents: 'read', 'id-token': 'write' })
  assert.equal(store.env, undefined)
  assert.equal(store['continue-on-error'], undefined)
  const download = store.steps.find(step => step.uses?.startsWith('actions/download-artifact@'))
  assert.deepEqual(download.with, { 'artifact-ids': '${{ needs.build.outputs.artifact_id }}', 'merge-multiple': true, path: '${{ runner.temp }}/extension-release' })
  assert.deepEqual(store.steps.slice(2), [download, config, verify, auth, upload, recovery])
  assert.ok(store.steps.every(step => !step['continue-on-error']))
  assert.doesNotMatch(JSON.stringify(store), /(?:pnpm|npm|yarn) (?:ci|install)|credentials_json/)
  assert.equal(verify.if, undefined)
  assert.equal(verify.run, 'node tooling/extension-release-store.mjs verify "$RUNNER_TEMP/extension-release"')
  assert.deepEqual(verify.env, { GH_TOKEN: '${{ github.token }}', CWS_PUBLISHER_ID: '${{ vars.CWS_PUBLISHER_ID }}' })
  assert.equal(config.if, "github.run_attempt == '1'")
  assert.equal(auth.if, "github.run_attempt == '1'")
  assert.match(auth.uses, /^google-github-actions\/auth@[a-f0-9]{40}$/)
  assert.deepEqual(auth.with, {
    workload_identity_provider: '${{ vars.CWS_WORKLOAD_IDENTITY_PROVIDER }}', service_account: '${{ vars.CWS_SERVICE_ACCOUNT }}',
    token_format: 'access_token', access_token_lifetime: '900s', access_token_scopes: 'https://www.googleapis.com/auth/chromewebstore',
    create_credentials_file: false, export_environment_variables: false
  })
  assert.equal(upload.if, "github.run_attempt == '1' && steps.auth.outcome == 'success'")
  assert.equal(upload.run, 'node tooling/extension-release-store.mjs upload "$RUNNER_TEMP/extension-release"')
  assert.deepEqual(upload.env, { CWS_PUBLISHER_ID: '${{ vars.CWS_PUBLISHER_ID }}', CWS_ACCESS_TOKEN: '${{ steps.auth.outputs.access_token }}' })
  assert.doesNotMatch(JSON.stringify(store.steps.filter(step => step !== upload)), /steps\.auth\.outputs|CWS_ACCESS_TOKEN/)
})

test('missing store configuration fails before auth and setup failures preserve a sanitized recovery summary', t => {
  const values = { CWS_PUBLISHER_ID: 'fixture-publisher', CWS_WORKLOAD_IDENTITY_PROVIDER: 'fixture-provider', CWS_SERVICE_ACCOUNT: 'fixture-account' }
  for (const key of Object.keys(values)) {
    assert.equal(config.env[key], '${{ vars.' + key + ' }}')
    for (const missing of ['', '  ']) {
      const result = spawnSync('bash', ['-e', '-c', config.run], { env: { ...values, [key]: missing }, encoding: 'utf8' })
      assert.equal(result.status, 1)
      assert.ok(result.stdout.includes(key))
      assert.doesNotMatch(result.stdout + result.stderr, /fixture-/)
    }
  }
  assert.equal(spawnSync('bash', ['-e', '-c', config.run], { env: values }).status, 0)
  const report = Function('failure', 'steps', `return (${recovery.if})`)
  for (const [check, login, expected] of [['failure', 'skipped', true], ['success', 'failure', true], ['success', 'skipped', false], ['success', 'success', false]]) {
    assert.equal(report(() => true, { store_config: { outcome: check }, auth: { outcome: login } }), expected)
  }
  const directory = mkdtempSync(join(tmpdir(), 'extension-store-summary-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const summary = join(directory, 'summary.md')
  const env = { ...values, GITHUB_STEP_SUMMARY: summary, GITHUB_SERVER_URL: 'https://github.com', GITHUB_REPOSITORY: 'slax-lab/slax-reader', GITHUB_RUN_ID: '123', CWS_ACCESS_TOKEN: 'fixture-token' }
  const result = spawnSync('bash', ['-e', '-c', recovery.run], { env, encoding: 'utf8' })
  assert.equal(result.status, 0)
  const text = readFileSync(summary, 'utf8')
  assert.match(text, /No upload attempted.*github\.com\/slax-lab\/slax-reader\/actions\/runs\/123/)
  assert.match(text, /Developer Dashboard.*Reruns do not upload/)
  assert.doesNotMatch(text + result.stdout + result.stderr, /fixture-/)
})

test('PR validation includes workflow, ZIP inspector and focused root tests', () => {
  const ci = load(read('.github/workflows/tooling-ci.yml'))
  assert.deepEqual(Object.keys(ci.on).sort(), ['pull_request', 'workflow_call'])
  assert.equal(ci.on.pull_request, null)
  const job = ci.jobs['extension-release']
  assert.equal(job.needs, 'changes')
  assert.ok(job.steps.some(step => step.run === 'pnpm test:extension-tooling'))
  for (const path of ['.github/workflows/extension-release.yml', 'tooling/extension-release-archive.py', 'tooling/extension-release-notes.mjs', 'tooling/extension-release-notes.test.mjs', 'tooling/extension-release-store.mjs', 'tooling/extension-release-store.test.mjs']) {
    const outputs = Object.fromEntries(Object.entries(selectScopes([path]).scopes).map(([key, value]) => [key, String(value)]))
    assert.equal(Function('needs', 'inputs', 'cancelled', `return (${job.if.replace(/^\$\{\{\s*|\s*\}\}$/g, '')})`)({ changes: { result: 'success', outputs } }, { full_validation: false }, () => false), true)
  }
  const scripts = JSON.parse(read('package.json')).scripts
  for (const suite of ['extension-release', 'extension-release-source', 'extension-release-package', 'extension-release-notes', 'extension-release-store', 'extension-release-workflow']) assert.ok(scripts['test:extension-tooling'].includes(`tooling/${suite}.test.mjs`))
})
