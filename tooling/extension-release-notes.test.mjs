import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { releaseNotes } from './extension-release-notes.mjs'
import { packageName, releaseIdentity } from './extension-release.mjs'

const manifest = 'apps/extension/package.json'
const popup = 'apps/extension/src/popup/main.ts'
const pkg = version => JSON.stringify({ name: packageName, version })

function fixture(t, version = '1.0.0') {
  const cwd = mkdtempSync(join(tmpdir(), 'extension-notes-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.test', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd, encoding: 'utf8', stdio: 'pipe' }).trim()
  function commit(subject, files) {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(cwd, path)), { recursive: true })
      writeFileSync(join(cwd, path), text)
    }
    git('add', '--all')
    git('commit', '-qm', subject)
    return git('rev-parse', 'HEAD')
  }
  const release = version => releaseIdentity({ branch: 'main', sha: git('rev-parse', 'HEAD'), manifest: { name: packageName, version } })
  git('init', '-qb', 'main')
  commit('Initial monorepo import', { [manifest]: pkg(version), [popup]: 'initial' })
  return { cwd, git, commit, release }
}

test('stable notes compare numeric ancestor tags, skip preview, unrelated and current tags, and remain deterministic', t => {
  const { git, commit, cwd, release } = fixture(t, '1.2.9')
  git('tag', 'ext-v1.2.9')
  git('checkout', '-qb', 'other')
  commit('unrelated branch', { [manifest]: pkg('1.2.12') })
  git('tag', 'ext-v1.2.12')
  git('checkout', '-q', 'main')
  const previous = commit('older subject', { [manifest]: pkg('1.2.10'), [popup]: 'older' })
  git('tag', '-a', 'ext-v1.2.10', '-m', 'previous stable')
  git('checkout', '-qb', 'beta')
  commit('feat(extension): add article saving (#7)', { [popup]: 'save' })
  git('tag', 'ext-v1.2.11-dev')
  git('tag', 'ext-v1.2.11-beta')
  git('tag', 'cli-v1.2.11')
  git('tag', 'ext-v01.2.12')
  commit('feat(extension): add article saving', { [popup]: 'save again' })
  commit('fix(web): web-only subject', { 'apps/web/menu.ts': 'menu' })
  commit('fix(extension): handle PDF saves', { [manifest]: pkg('1.2.13'), [popup]: 'saved', 'openspec/changes/popup/tasks.md': 'tested', 'docs/extension/README.md': 'details' })
  git('checkout', '-q', 'main')
  git('merge', '--no-ff', 'beta', '-m', 'promote all products')
  const candidate = release('1.2.13')
  const notes = releaseNotes(candidate, cwd)
  assert.deepEqual(notes.baseline, { tag: 'ext-v1.2.10', commit: previous })
  assert.match(notes.body, /Slax Reader Extension v1\.2\.13\n\nAdded:\n- add article saving\n\nFixed:\n- handle PDF saves/)
  assert.doesNotMatch(notes.body, /older subject|promote all|unrelated branch|web-only|#7/)
  git('tag', candidate.tag)
  assert.deepEqual(releaseNotes(candidate, cwd), notes)
})

test('mixed, reverted, test-only and unsafe changes do not leak unrelated claims or escape the copy block', t => {
  const { git, commit, cwd, release } = fixture(t)
  git('tag', 'ext-v1.0.0')
  commit('feat(web): web-only paywall', { [popup]: 'new popup', 'apps/web/pay.ts': 'paywall' })
  commit('feat(extension): ship a toolbar', { 'apps/extension/tests/button.test.ts': 'test' })
  commit('fix(extension): reverted bug', { 'apps/extension/tmp.js': 'x' })
  git('revert', '--no-edit', 'HEAD')
  commit('fix: ```\u2028::warning:: <img src=x> @all', { 'apps/extension/src/locales/en.json': '{}' })
  commit('chore: release', { [manifest]: pkg('1.0.1') })
  const { body } = releaseNotes(release('1.0.1'), cwd)
  assert.match(body, /Updated the toolbar popup\./)
  assert.match(body, /Updated extension tests\./)
  assert.match(body, /Updated extension translations\./)
  assert.doesNotMatch(body, /paywall|ship a toolbar|reverted bug|warning|<img|@all|\u2028|Added:|Fixed:/)
  assert.equal(body.match(/```/g).length, 2)
})

test('a later edit to the same file does not resurrect a reverted fix', t => {
  const { git, commit, cwd, release } = fixture(t)
  git('tag', 'ext-v1.0.0')
  commit('fix(extension): broken feature to be reverted', { [popup]: 'broken' })
  git('revert', '--no-edit', 'HEAD')
  commit('fix(extension): real fix', { [popup]: 'fixed', [manifest]: pkg('1.0.1') })
  const { body } = releaseNotes(release('1.0.1'), cwd)
  assert.doesNotMatch(body, /broken feature|Revert/)
  assert.match(body, /Fixed:\n- real fix/)
})

test('reverting a revert restores the original subject without the revert subjects', t => {
  const { git, commit, cwd, release } = fixture(t)
  git('tag', 'ext-v1.0.0')
  commit('feat(extension): restore popup', { [popup]: 'restored' })
  git('revert', '--no-edit', 'HEAD')
  git('revert', '--no-edit', 'HEAD')
  commit('chore: release', { [manifest]: pkg('1.0.1') })
  const { body } = releaseNotes(release('1.0.1'), cwd)
  assert.match(body, /Added:\n- restore popup/)
  assert.doesNotMatch(body, /Revert|Reapply/)
})

test('first release, a version-only bump and an actual configuration edit are distinct', t => {
  const { git, commit, cwd, release } = fixture(t)
  const first = releaseNotes(release('1.0.0'), cwd)
  assert.equal(first.baseline, null)
  assert.match(first.body, /First stable extension release/)
  assert.doesNotMatch(first.body, /monorepo/)
  git('tag', 'ext-v1.0.0')
  commit('feat: misleading title', { [manifest]: pkg('1.0.1') })
  const { body } = releaseNotes(release('1.0.1'), cwd)
  assert.match(body, /v1\.0\.1[\s\S]*package version updated/)
  assert.doesNotMatch(body, /misleading|Added:/)
  git('tag', 'ext-v1.0.1')
  commit('chore: update build config', { [manifest]: JSON.stringify({ name: packageName, version: '1.0.2', type: 'module' }) })
  assert.match(releaseNotes(release('1.0.2'), cwd).body, /update build config/)
})

test('notes reject shallow history, missing revisions and mismatched source versions', t => {
  const { git, commit, cwd, release } = fixture(t)
  commit('update', { [manifest]: pkg('1.0.1') })
  const candidate = release('1.0.1')
  assert.throws(() => releaseNotes({ ...candidate, commit: 'b'.repeat(40) }, cwd))
  assert.throws(() => releaseNotes(release('1.0.0'), cwd), /version differs/)
  writeFileSync(join(cwd, '.git/shallow'), git('rev-parse', 'HEAD') + '\n')
  assert.throws(() => releaseNotes(candidate, cwd), /complete Git history/)
})
