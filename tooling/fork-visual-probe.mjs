#!/usr/bin/env node
// Fork visual-evidence transport probe. See fork-visual-probe-lib.mjs and
// openspec/changes/deliver-pr-visual-evidence/tasks.md, section 1.
//
// Default: read-only preflight. Nothing is uploaded or edited without --publish.
// All GitHub calls go through `gh`, which owns authentication; this script never
// reads or prints a token.
//
//   node tooling/fork-visual-probe.mjs --fork <owner/repo> --fixtures <dir>
//   node tooling/fork-visual-probe.mjs --fork <owner/repo> --fixtures <dir> --pr <n> --publish
//   node tooling/fork-visual-probe.mjs --pr <n> --verify <state.json>
import { execFileSync } from 'node:child_process'
import { readFileSync, statSync, writeFileSync, mkdtempSync } from 'node:fs'
import { basename, join } from 'node:path'
import { tmpdir } from 'node:os'
import { parseArgs } from 'node:util'
import {
  classifyFile, preflight, parseUploadResponse, uploadUrl, renderSection,
  replaceSection, checkRendered, renderedComplete,
} from './fork-visual-probe-lib.mjs'

const UPSTREAM = 'slax-lab/slax-reader'
const FILES = ['continue-before.png', 'continue-after.png', 'calendar-before.png', 'calendar-after.png', 'interaction.mp4']

function gh(args, input) {
  return execFileSync('gh', args, { encoding: 'utf8', input, stdio: ['pipe', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 })
}
function ghJson(args) { return JSON.parse(gh(args)) }

function readRepo(fullName) {
  const [owner, name] = fullName.split('/')
  const q = 'query($o:String!,$n:String!){repository(owner:$o,name:$n){nameWithOwner databaseId visibility isFork hasIssuesEnabled viewerPermission parent{nameWithOwner}}}'
  const r = ghJson(['api', 'graphql', '-f', `query=${q}`, '-f', `o=${owner}`, '-f', `n=${name}`]).data.repository
  return {
    fullName: r.nameWithOwner, id: r.databaseId, visibility: r.visibility.toLowerCase(), isFork: r.isFork,
    parentFullName: r.parent?.nameWithOwner, hasIssues: r.hasIssuesEnabled, viewerPermission: r.viewerPermission,
  }
}

function snapshot(fork) {
  const issues = ghJson(['api', `repos/${fork}/issues?state=all&per_page=1`]).length
  const branches = ghJson(['api', `repos/${fork}/branches?per_page=100`]).map((b) => b.name).sort()
  const settings = readRepo(fork)
  return { issues, branches, hasIssues: settings.hasIssues, visibility: settings.visibility }
}

function upload(path, repositoryId) {
  const { contentType } = classifyFile(basename(path), statSync(path).size)
  const url = uploadUrl({ name: basename(path), contentType, repositoryId })
  const out = execFileSync('gh', ['api', '--method', 'POST', '-H', 'Content-Type: application/octet-stream', '-H', 'Accept: application/vnd.github+json', '--input', path, url], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 })
  return parseUploadResponse(JSON.parse(out))
}

function anonymousStatus(url) {
  try {
    const out = execFileSync('curl', ['-sS', '-L', '--max-time', '20', '--max-redirs', '5', '-o', '/dev/null', '-w', '%{http_code} %{content_type} %{size_download}', url], { encoding: 'utf8' })
    const [code, type, size] = out.trim().split(' ')
    return { code: Number(code), type, size: Number(size) }
  } catch (e) { return { code: 0, type: '', size: 0, error: String(e.message).slice(0, 120) } }
}

function verify(pr, state) {
  const pull = ghJson(['api', '-H', 'Accept: application/vnd.github.full+json', `repos/${UPSTREAM}/pulls/${pr}`])
  const rendered = checkRendered({ bodyHtml: pull.body_html, images: state.images, video: state.video })
  const media = [...state.images, state.video].filter(Boolean).map((a) => ({ id: a.id, ...anonymousStatus(a.url) }))
  const mediaOk = media.every((m) => m.code === 200 && m.size > 0 && /^(image|video)\//.test(m.type))
  return { pr: pull.html_url, draft: pull.draft, head: pull.head?.repo?.full_name, rendered, media, ok: renderedComplete(rendered) && mediaOk }
}

const { values } = parseArgs({ options: {
  fork: { type: 'string' }, fixtures: { type: 'string' }, pr: { type: 'string' },
  publish: { type: 'boolean', default: false }, verify: { type: 'string' },
} })

try {
  if (values.verify) {
    const state = JSON.parse(readFileSync(values.verify, 'utf8'))
    const v = verify(values.pr ?? state.pr, state)
    console.log(JSON.stringify(v, null, 2))
    process.exit(v.ok ? 0 : 1)
  }
  if (!values.fork || !values.fixtures) throw new Error('--fork and --fixtures are required')
  const upstream = readRepo(UPSTREAM)
  const fork = readRepo(values.fork)
  const problems = preflight({ upstream, fork })
  const files = FILES.map((f) => join(values.fixtures, f))
  for (const f of files) classifyFile(basename(f), statSync(f).size)
  console.log(JSON.stringify({ upstream: { fullName: upstream.fullName, viewerPermission: upstream.viewerPermission }, fork, problems }, null, 2))
  if (problems.length) { console.error('Preflight failed. Nothing was uploaded.'); process.exit(2) }
  if (!values.publish) { console.log('Preflight passed. Re-run with --pr <draft number> --publish to upload.'); process.exit(0) }
  if (!values.pr) throw new Error('--publish needs --pr <number> of an existing draft pull request from this fork')

  const pull = ghJson(['api', `repos/${UPSTREAM}/pulls/${values.pr}`])
  if (!pull.draft) throw new Error('the target pull request must be a draft')
  if (pull.head?.repo?.full_name !== fork.fullName) throw new Error('the target pull request must come from the given fork')

  const before = snapshot(fork.fullName)
  const [cb, ca, kb, ka, vid] = files.map((f) => upload(f, fork.id))
  const section = renderSection({
    groups: [
      { title: 'Continue reading, two bookmarks.', caption: 'Synthetic fixture, light theme, 932px.', before: cb, after: ca },
      { title: 'Reading calendar, empty month.', caption: 'Synthetic fixture, light theme, 240px sidebar.', before: kb, after: ka },
    ],
    video: { ...vid, caption: 'Synthetic silent interaction; it should play inline.' },
  })
  const dir = mkdtempSync(join(tmpdir(), 'visual-probe-'))
  const bodyFile = join(dir, 'body.md')
  writeFileSync(bodyFile, replaceSection(pull.body, section))
  gh(['api', '--method', 'PATCH', `repos/${UPSTREAM}/pulls/${values.pr}`, '-F', `body=@${bodyFile}`])
  const state = { pr: Number(values.pr), images: [cb, ca, kb, ka], video: vid }
  const stateFile = join(dir, 'state.json')
  writeFileSync(stateFile, JSON.stringify(state, null, 2))
  const after = snapshot(fork.fullName)
  const result = verify(values.pr, state)
  const sideEffects = { issuesBefore: before.issues, issuesAfter: after.issues, branchesChanged: JSON.stringify(before.branches) !== JSON.stringify(after.branches), settingsChanged: before.hasIssues !== after.hasIssues || before.visibility !== after.visibility }
  console.log(JSON.stringify({ stateFile, result, sideEffects }, null, 2))
  const clean = sideEffects.issuesBefore === sideEffects.issuesAfter && !sideEffects.branchesChanged && !sideEffects.settingsChanged
  process.exit(result.ok && clean ? 0 : 1)
} catch (e) {
  console.error(String(e.stderr || e.message).slice(0, 600))
  process.exit(1)
}
