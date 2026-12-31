// Test helper: which GITHUB_TOKEN permissions a set of REST and GraphQL calls
// needs, and whether a workflow job grants them. Tests record the calls a module
// makes against its fixtures and assert the job's permissions cover them, so a
// permission narrowed in a workflow fails a test instead of failing in
// production with a 403 that a catch turns into a silent wrong answer.
import { readFileSync } from 'node:fs'

const rank = { none: 0, read: 1, write: 2 }

/** The scope and level one call needs, or undefined for metadata-only calls. */
export function scopeOf(method, path) {
  const m = String(method ?? 'GET').toUpperCase()
  const p = String(path ?? '').replace(/^https:\/\/api\.github\.com/, '').replace(/\?.*$/, '')
  const write = m !== 'GET'
  if (p === '/graphql') return ['pull-requests', 'read']
  if (/\/actions\/workflows\/[^/]+\/dispatches$/.test(p)) return ['actions', 'write']
  if (/\/actions\//.test(p)) return ['actions', write ? 'write' : 'read']
  if (/\/issues\/\d+\/labels(\/|$)/.test(p)) return write ? ['pull-requests', 'write'] : ['issues', 'read']
  if (/^\/repos\/[^/]+\/[^/]+\/labels$/.test(p)) return ['issues', write ? 'write' : 'read']
  if (/\/issues(\/|$)/.test(p)) return ['issues', write ? 'write' : 'read']
  if (/\/pulls(\/|$)/.test(p)) return ['pull-requests', write ? 'write' : 'read']
  if (/\/check-runs$/.test(p)) return ['checks', write ? 'write' : 'read']
  if (/\/commits\/[^/]+\/status$/.test(p) || /\/statuses\//.test(p)) return ['statuses', write ? 'write' : 'read']
  if (/\/commits\//.test(p)) return ['contents', 'read']
  // /repos/{repo} and /collaborators/{user}/permission need only Metadata read,
  // which every token has.
  if (/^\/repos\/[^/]+\/[^/]+$/.test(p) || /\/collaborators\/[^/]+\/permission$/.test(p)) return undefined
  throw new Error(`scopeOf: unmapped GitHub call ${m} ${p}`)
}

/** Permissions of a workflow, or of one job when it declares its own. */
export function workflowPermissions(file, job) {
  const lines = readFileSync(new URL(`../.github/workflows/${file}`, import.meta.url), 'utf8').split('\n')
  const block = (start, indent) => {
    const out = {}
    for (let i = start + 1; i < lines.length; i++) {
      const line = lines[i]
      if (!line.trim() || line.trim().startsWith('#')) continue
      const lead = line.length - line.trimStart().length
      if (lead <= indent) break
      const kv = /^\s*([a-z-]+):\s*(read|write|none)\s*$/.exec(line)
      if (kv) out[kv[1]] = kv[2]
    }
    return out
  }
  if (job) {
    const j = lines.findIndex(l => l === `  ${job}:`)
    if (j < 0) throw new Error(`no job ${job} in ${file}`)
    for (let i = j + 1; i < lines.length && !/^  [a-z]/.test(lines[i]); i++) {
      if (lines[i] === '    permissions:') return block(i, 4)
    }
  }
  const top = lines.findIndex(l => l === 'permissions:')
  return top < 0 ? {} : block(top, 0)
}

/** The calls whose scope the granted permissions do not cover. */
export function missingScopes(calls, granted) {
  const missing = new Set()
  for (const [method, path] of calls) {
    const need = scopeOf(method, path)
    if (need && (rank[granted[need[0]] ?? 'none'] ?? 0) < rank[need[1]]) missing.add(`${need[0]}: ${need[1]} for ${String(method).toUpperCase()} ${String(path).replace(/\?.*$/, '')}`)
  }
  return [...missing]
}
