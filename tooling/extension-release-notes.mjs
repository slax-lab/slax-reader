import { execFileSync } from 'node:child_process'
import { isDeepStrictEqual } from 'node:util'
import { compareVersions } from './cli-release.mjs'

const prefix = 'apps/extension/'
const manifest = `${prefix}package.json`
const stableTag = /^ext-v((?:0|[1-9]\d{0,4})\.(?:0|[1-9]\d{0,4})\.(?:0|[1-9]\d{0,4}))$/
const testPath = path => /\/(tests?|__tests__|fixtures)\/|\.(test|spec)\./.test(path)

function previousTag(git, release) {
  const tags = git('tag', '--list', 'ext-v*', '--merged', release.commit).split('\n')
  let previous
  for (const tag of tags) {
    const version = stableTag.exec(tag)?.[1]
    if (!version || version === '0.0.0' || version.split('.').some(n => Number(n) > 65535)) continue
    if (compareVersions(version, release.version) < 0 && (!previous || compareVersions(version, previous) > 0)) previous = version
  }
  if (!previous) return null
  const tag = `ext-v${previous}`
  return { tag, commit: git('rev-parse', '--verify', `refs/tags/${tag}^{commit}`).trim() }
}

function area(path) {
  if (testPath(path)) return 'extension tests'
  if (path === manifest) return 'extension package configuration'
  if (path.includes('/popup/')) return 'the toolbar popup'
  if (path.endsWith('/articleFrame.ts') || path.endsWith('/website.ts')) return 'article capture'
  if (path.includes('/locales/')) return 'extension translations'
  if (path.includes('/background/')) return 'background processing'
  if (path.includes('/components/')) return 'extension controls'
  if (path.includes('/content/')) return 'page integration'
  return 'the extension'
}

function effectiveCommits(git, range) {
  // Walk children first: a reverted revert must not cancel the original change.
  const log = git('log', '--full-history', '--topo-order', '--no-merges', '-z', '--format=%H%x00%b', range, '--', prefix)
  const fields = log.split('\0')
  const reverted = new Set()
  const active = []
  for (let i = 0; i + 1 < fields.length; i += 2) {
    const sha = fields[i]
    if (reverted.has(sha)) continue
    const target = /^This reverts commit ([a-f0-9]{40})[.,]$/m.exec(fields[i + 1])?.[1]
    if (target) reverted.add(target)
    else active.push(sha)
  }
  return active.reverse()
}

function summarize(git, baseline, commit) {
  const net = new Set(git('diff', '--no-renames', '--name-only', '-z', baseline.commit, commit, '--', prefix).split('\0').filter(Boolean))
  if (net.has(manifest)) {
    const metadata = rev => {
      const pkg = JSON.parse(git('show', `${rev}:${manifest}`))
      delete pkg.version
      return pkg
    }
    if (isDeepStrictEqual(metadata(baseline.commit), metadata(commit))) {
      net.delete(manifest)
      if (!net.size) return '- Extension package version updated.'
    }
  }
  const groups = { Added: new Set(), Fixed: new Set(), Other: new Set() }
  const covered = new Set()
  const neutral = paths => {
    for (const path of paths) groups.Other.add(`Updated ${area(path)}.`)
  }
  for (const sha of effectiveCommits(git, `${baseline.commit}..${commit}`)) {
    // Inspect the entire commit before accepting its subject; a scoped log hides mixed changes.
    const paths = git('diff-tree', '--root', '--no-commit-id', '--name-only', '--no-renames', '-r', '-z', sha).split('\0').filter(Boolean)
    const changed = paths.filter(path => net.has(path))
    if (!changed.length) continue
    for (const path of changed) covered.add(path)
    const runtime = changed.filter(path => !testPath(path))
    // Reviewed extension work often carries its OpenSpec plan and release documentation.
    const mixed = paths.some(path => !path.startsWith(prefix) && !path.startsWith('openspec/') && !path.startsWith('docs/extension/'))
    if (!runtime.length || mixed) {
      neutral(runtime.length ? runtime : changed)
      continue
    }
    // Subjects stay on one line inside a fenced text block, never in workflow commands.
    const subject = git('show', '-s', '--format=%s', sha).replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ').replaceAll('`', "'").replace(/\s+/g, ' ').trim()
    const conventional = /^(\w+)(?:\([^)]*\))?!?:\s+(.+)$/.exec(subject)
    const text = (conventional?.[2] ?? subject).replace(/\s+\(#\d+\)$/, '')
    if (!text || text.length > 200 || /::|<|>|@|https?:\/\//i.test(text)) {
      neutral(runtime)
      continue
    }
    const group = conventional?.[1] === 'feat' ? 'Added' : conventional?.[1] === 'fix' ? 'Fixed' : 'Other'
    groups[group].add(text)
  }
  // A merge conflict resolution can be the only source of an extension change.
  neutral([...net].filter(path => !covered.has(path)))
  const sections = Object.entries(groups).filter(([, items]) => items.size).map(([name, items]) => `${name}:\n${[...items].map(item => `- ${item}`).join('\n')}`)
  return sections.join('\n\n') || '- No net extension changes.'
}

export function releaseNotes(release, cwd) {
  if (release.channel !== 'stable' || release.tag !== `ext-v${release.version}` || !stableTag.test(release.tag) || !/^[a-f0-9]{40}$/.test(release.commit)) throw new Error('Invalid stable extension notes source')
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] })
  if (git('rev-parse', '--is-shallow-repository').trim() !== 'false') throw new Error('Extension notes require complete Git history')
  if (JSON.parse(git('show', `${release.commit}:${manifest}`)).version !== release.version) throw new Error('Extension notes version differs from source')
  const baseline = previousTag(git, release)
  const changes = baseline ? summarize(git, baseline, release.commit) : '- First stable extension release.'
  const url = `https://github.com/${release.repository}`
  const comparison = baseline ? `Compared with [${baseline.tag}](${url}/releases/tag/${baseline.tag}). ` : ''
  const body = `\`\`\`text\nSlax Reader Extension v${release.version}\n\n${changes}\n\`\`\`\n\n${comparison}Source: [${release.commit.slice(0, 7)}](${url}/commit/${release.commit}).\n`
  if (Buffer.byteLength(body) > 100000) throw new Error('Extension notes exceed the publication size limit')
  return { body, baseline }
}
