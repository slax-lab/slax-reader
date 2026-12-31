#!/usr/bin/env node
// pnpm pr:visuals: publish the Key visuals of a pull request (OpenSpec change
// deliver-pr-visual-evidence, design decision 2). Logic lives in
// pr-visuals-lib.mjs; this file only performs the side effects.
//
//   pnpm pr:visuals --pr <n> --manifest <file.json>            preview, no writes
//   pnpm pr:visuals --pr <n> --manifest <file.json> --publish  upload, edit, verify
//
// Options: --allow-ready (publish to a non-draft PR; review is still never
// requested), --head <sha> (refuse unless the PR head is this commit),
// --reuse-unchanged (reuse uploads of identical files made for an older head).
//
// All GitHub calls go through `gh`, which owns authentication; this script never
// reads or prints a token. Media probes use curl with no credentials.
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, renameSync, existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import { run, uploadUrl, sha256, sanitize, UPSTREAM, MAX_BYTES } from './pr-visuals-lib.mjs'

const exec = promisify(execFile)

async function gh(args) {
  const { stdout } = await exec('gh', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120_000 })
  return stdout
}
const ghJson = async (args) => JSON.parse(await gh(args))

function mapPull(p) {
  return {
    number: p.number, state: p.state, draft: p.draft, baseRepo: p.base?.repo?.full_name, headSha: p.head?.sha,
    headRepo: p.head?.repo?.full_name, body: p.body ?? '', htmlUrl: p.html_url,
  }
}

export const github = {
  async readPull(pr) { return mapPull(await ghJson(['api', `repos/${UPSTREAM}/pulls/${pr}`])) },
  async readPullFull(pr) {
    const p = await ghJson(['api', '-H', 'Accept: application/vnd.github.full+json', `repos/${UPSTREAM}/pulls/${pr}`])
    return { ...mapPull(p), bodyHtml: p.body_html ?? '' }
  },
  async readRepo(fullName) {
    const [owner, name] = fullName.split('/')
    const q = 'query($o:String!,$n:String!){repository(owner:$o,name:$n){nameWithOwner databaseId visibility isFork viewerPermission parent{nameWithOwner}}}'
    const r = (await ghJson(['api', 'graphql', '-f', `query=${q}`, '-f', `o=${owner}`, '-f', `n=${name}`])).data.repository
    return { fullName: r.nameWithOwner, id: r.databaseId, visibility: String(r.visibility).toLowerCase(), isFork: r.isFork, parentFullName: r.parent?.nameWithOwner, viewerPermission: r.viewerPermission }
  },
  async uploadAsset({ path, name, contentType, repositoryId }) {
    const url = uploadUrl({ name, contentType, repositoryId })
    return ghJson(['api', '--method', 'POST', '-H', 'Content-Type: application/octet-stream', '-H', 'Accept: application/vnd.github+json', '--input', path, url])
  },
  async patchBody(pr, body) {
    const dir = mkdtempSync(join(tmpdir(), 'pr-visuals-body-'))
    try {
      const file = join(dir, 'body.md')
      writeFileSync(file, body)
      await gh(['api', '--method', 'PATCH', `repos/${UPSTREAM}/pulls/${pr}`, '-F', `body=@${file}`])
    } finally { rmSync(dir, { recursive: true, force: true }) }
  },
}

// One anonymous GET per hop: no redirects followed by curl, no config file,
// no netrc, bounded time and size. The caller validates every hop.
export async function fetchHop(url) {
  const dir = mkdtempSync(join(tmpdir(), 'pr-visuals-probe-'))
  const out = join(dir, 'media')
  try {
    const { stdout } = await exec('curl', ['-q', '-sS', '--proto', '=https', '--max-time', '30', '--max-filesize', String(MAX_BYTES + 1024 * 1024),
      '-o', out, '-w', '%{http_code}\n%{content_type}\n%{redirect_url}\n%{size_download}', url], { encoding: 'utf8', timeout: 40_000 })
    const [code, contentType, location, size] = stdout.split('\n')
    const body = existsSync(out) ? readFileSync(out) : Buffer.alloc(0)
    return { code: Number(code), contentType, location, size: Number(size), sha256: sha256(body) }
  } catch (e) {
    return { error: true, curlExit: typeof e.code === 'number' ? e.code : undefined }
  } finally { rmSync(dir, { recursive: true, force: true }) }
}

// Upload state lives outside the repository, keyed by PR; entries are keyed by
// head sha, upload repository and file sha256.
const stateDir = join(tmpdir(), 'slax-pr-visuals')
const statePath = (pr) => join(stateDir, `pr-${pr}.json`)
const state = {
  async load(pr) {
    try { const s = JSON.parse(readFileSync(statePath(pr), 'utf8')); return s?.version === 1 && s.pr === pr ? s : undefined } catch { return undefined }
  },
  async save(pr, s) {
    mkdirSync(stateDir, { recursive: true, mode: 0o700 })
    const tmp = `${statePath(pr)}.${process.pid}.tmp`
    writeFileSync(tmp, JSON.stringify(s, null, 2), { mode: 0o600 })
    renameSync(tmp, statePath(pr))
  },
}

async function main() {
  const { values } = parseArgs({ options: {
    pr: { type: 'string' }, manifest: { type: 'string' }, publish: { type: 'boolean', default: false },
    'allow-ready': { type: 'boolean', default: false }, head: { type: 'string' }, 'reuse-unchanged': { type: 'boolean', default: false },
  } })

  try {
    if (!values.pr || !values.manifest) throw new Error('usage: pnpm pr:visuals --pr <number> --manifest <file.json> [--publish] [--allow-ready] [--head <sha>] [--reuse-unchanged]')
    const manifestPath = resolve(values.manifest)
    let manifest
    try { manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) } catch (e) { throw new Error(`cannot read manifest: ${e.message}`) }
    const { exitCode, result, section } = await run({
      pr: /^\d+$/.test(values.pr) ? Number(values.pr) : NaN, manifest, manifestDir: dirname(manifestPath), publish: values.publish,
      allowReady: values['allow-ready'], expectedHead: values.head, reuseUnchanged: values['reuse-unchanged'],
    }, { github, state, fetchHop, sleep: (ms) => new Promise((r) => setTimeout(r, ms)) })
    if (section) console.log(`${section}\n`)
    console.log(JSON.stringify(result, null, 2))
    process.exit(exitCode)
  } catch (e) {
    console.error(sanitize(e.message))
    process.exit(2)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main()
