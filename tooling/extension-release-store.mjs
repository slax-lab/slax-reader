import { createHash } from 'node:crypto'
import { appendFileSync, readFileSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { ensureReleaseTag } from './cli-release.mjs'
import * as extension from './extension-release.mjs'

const itemId = extension.profiles.main.extensionId
const dashboard = '[Developer Dashboard](https://chrome.google.com/webstore/devconsole/)'
const store = 'https://chromewebstore.googleapis.com'

// Only fixed, locally authored diagnostics may reach logs or the Actions summary.
class DraftError extends Error {}
function requireDraft(condition, message) {
  if (!condition) throw new DraftError(message)
}

function production(release) {
  requireDraft(release.repository === extension.repository && release.branch === 'main' && release.channel === 'stable' &&
    release.profile === 'production' && release.extensionId === itemId && release.version === release.baseVersion &&
    release.tag === `ext-v${release.version}`, 'Expected the production extension release.')
}

export async function verifyPublished(release, zip, { request = extension.githubRequest, readAsset = extension.readAsset } = {}) {
  production(release)
  await ensureReleaseTag(release, request, { create: false })
  const remote = await request(`/releases/tags/${release.tag}`)
  requireDraft(remote?.tag_name === release.tag && remote.draft === false && remote.prerelease === false && Array.isArray(remote.assets), 'Stable GitHub Release missing or mismatched.')
  const checksum = Buffer.from(`${release.sha256}  ${release.filename}\n`)
  for (const [name, expected] of [[release.filename, zip], ['SHA256SUMS', checksum]]) {
    const matches = remote.assets.filter(asset => asset.name === name)
    requireDraft(matches.length === 1 && matches[0].state === 'uploaded' && matches[0].size === expected.length, 'Missing, duplicate or incomplete GitHub asset.')
    requireDraft(expected.equals(await readAsset(matches[0])), 'GitHub asset differs from the verified build.')
  }
  const file = await request('/contents/apps/extension/package.json?ref=main')
  requireDraft(file?.encoding === 'base64' && typeof file.content === 'string', 'Cannot verify the current main version.')
  const manifest = JSON.parse(Buffer.from(file.content, 'base64').toString('utf8'))
  requireDraft(manifest.name === extension.packageName && manifest.version === release.version, 'The extension on main has changed. Check the newest stable Release.')
  await ensureReleaseTag(release, request, { create: false })
}

// Chrome versions have one to four numeric components; missing components compare as zero.
function versionNumber(version) {
  requireDraft(typeof version === 'string' && /^(?:0|[1-9]\d{0,4})(?:\.(?:0|[1-9]\d{0,4})){0,3}$/.test(version), 'Cannot compare store versions.')
  const parts = version.split('.').map(Number)
  requireDraft(parts.every(n => n <= 65535) && parts.some(Boolean), 'Invalid store version.')
  return [...parts, 0, 0, 0].slice(0, 4).reduce((value, part) => value * 65536n + BigInt(part), 0n)
}

function checkStatus(status, release) {
  const published = status.publishedItemRevisionStatus
  requireDraft(!status.takenDown && !status.warned && published?.state === 'PUBLISHED', 'Check the production item and any policy notices.')
  requireDraft(status.submittedItemRevisionStatus == null, 'A submission exists. Resolve it before another upload.')
  requireDraft([undefined, 'NOT_FOUND', 'SUCCEEDED', 'FAILED'].includes(status.lastAsyncUploadState), 'Another upload is active or its state is unknown.')
  const channels = published.distributionChannels
  requireDraft(Array.isArray(channels) && channels.length === 1 && (channels[0]?.deployPercentage ?? 100) === 100, 'Check current rollout and published channels.')
  const live = versionNumber(channels[0]?.crxVersion)
  requireDraft(live < versionNumber(release.version), 'This version or a newer one is already published.')
  const previous = release.notes.baseline
  if (previous !== null) requireDraft(live >= versionNumber(previous.tag.slice('ext-v'.length)), 'The previous stable release may still be a draft. Reconcile it first.')
}

function resource(publisher) {
  requireDraft(typeof publisher === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(publisher), 'Check CWS_PUBLISHER_ID in the protected environment.')
  return `publishers/${publisher}/items/${itemId}`
}

async function fetchStatus(name, token, fetchImpl, timeout = 30000) {
  requireDraft(token && !/\s/.test(token), 'Check the Google authorization configuration.')
  const response = await fetchImpl(`${store}/v2/${name}:fetchStatus`, {
    method: 'GET', headers: { Authorization: `Bearer ${token}` }, redirect: 'error', signal: AbortSignal.timeout(timeout)
  })
  requireDraft(response.ok, 'Store status unavailable. Check authorization and item access.')
  const result = await response.json()
  requireDraft(result?.name === name && result.itemId === itemId, 'Store item identity could not be verified.')
  return result
}

export async function checkConnection(env = process.env, fetchImpl = fetch) {
  try {
    requireDraft(env.GITHUB_REPOSITORY === extension.repository && env.GITHUB_EVENT_NAME === 'push' &&
      env.GITHUB_REF === 'refs/heads/main' && env.GITHUB_RUN_ATTEMPT === '1', 'Not a first-attempt production push.')
    const status = await fetchStatus(resource(env.CWS_PUBLISHER_ID), env.CWS_ACCESS_TOKEN, fetchImpl)
    const live = status.publishedItemRevisionStatus
    const channels = live?.distributionChannels
    requireDraft(live?.state === 'PUBLISHED' && Array.isArray(channels) && channels.length > 0 && channels.length <= 10, 'Cannot verify the published revision.')
    const versions = channels.map(channel => {
      versionNumber(channel?.crxVersion)
      return channel.crxVersion
    })
    const submission = status.submittedItemRevisionStatus
    if (submission != null) requireDraft(['PENDING_REVIEW', 'STAGED', 'PUBLISHED', 'PUBLISHED_TO_TESTERS', 'REJECTED', 'CANCELLED'].includes(submission.state), 'Cannot verify submission status.')
    return `Read-only store check: ${itemId} · Published: ${versions.join(', ')} · Submission: ${submission?.state ?? 'none reported'}. This does not verify upload access or rule out a draft.`
  } catch (error) {
    throw new Error(error instanceof DraftError ? error.message : 'Store check failed. Verify connectivity and the production item.')
  }
}

export async function uploadDraft(release, zip, { publisher, token, fetchImpl = fetch, sleep = delay, now = Date.now }) {
  production(release)
  const name = resource(publisher)
  const before = await fetchStatus(name, token, fetchImpl)
  checkStatus(before, release)
  try {
    return await sendPackage(name, release, zip, { token, fetchImpl, sleep, now })
  } catch (error) {
    if (error instanceof DraftError) throw error
    throw new DraftError('Upload outcome uncertain. Check the draft before recovery.')
  }
}

async function sendPackage(name, release, zip, { token, fetchImpl, sleep, now }) {
  // Exactly one write. A failed response can still mean the server received the ZIP.
  const response = await fetchImpl(`${store}/upload/v2/${name}:upload`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/zip' },
    redirect: 'error', signal: AbortSignal.timeout(90000), body: zip
  })
  requireDraft(response.ok, 'Upload was not confirmed. Check the draft before recovery.')
  const sent = await response.json()
  requireDraft(sent?.name === name && sent.itemId === itemId, 'Store item identity could not be verified.')
  if (sent.uploadState === 'SUCCEEDED') {
    requireDraft(sent.crxVersion === release.version, 'Unexpected uploaded version. Check the draft before recovery.')
    return 'Draft uploaded. Verify the package, copy the release notes and submit manually when ready.'
  }
  requireDraft(sent.uploadState === 'IN_PROGRESS', 'Store rejected the upload or returned an unknown state.')
  const deadline = now() + 300000
  // The POST already confirmed processing. It may finish before the first poll.
  for (let wait = 2000; now() < deadline; wait = Math.min(15000, wait * 2)) {
    await sleep(Math.min(wait, deadline - now()))
    const remaining = deadline - now()
    if (remaining <= 0) break
    const status = await fetchStatus(name, token, fetchImpl, Math.min(remaining, 30000))
    const state = status.lastAsyncUploadState
    if (state === 'SUCCEEDED') {
      return 'Store reports asynchronous success. The draft version is not independently verified. Check it in the dashboard before submitting manually.'
    }
    requireDraft(state === 'IN_PROGRESS', 'Upload failed or processing status is unavailable.')
  }
  throw new DraftError('Upload outcome uncertain after five minutes. Do not retry automatically.')
}

export async function runStore(command, directory, { env = process.env, cwd, ...adapters } = {}) {
  if (command === 'check') {
    let message
    try {
      message = await checkConnection(env, adapters.fetchImpl)
      return message
    } catch (error) {
      message = `Read-only store check failed: ${error.message}`
      throw error
    } finally {
      if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${message}\n`)
    }
  }
  let release
  function report(message) {
    const identity = release ? `[${release.tag}](https://github.com/${extension.repository}/releases/tag/${release.tag}) · SHA-256: \`${release.sha256}\`\n\n` : ''
    const text = `### Chrome Web Store draft\n\n${identity}${message}\n\nCheck the ${dashboard} before any manual upload. No review or publication was requested.\n`
    if (env.GITHUB_STEP_SUMMARY) {
      try { appendFileSync(env.GITHUB_STEP_SUMMARY, text) }
      catch { console.warn('Could not write the Actions summary. Check the store job log.') }
    }
    return message
  }
  try {
    requireDraft(['verify', 'upload'].includes(command) && directory, 'Expected verify or upload and the artifact directory.')
    const { eligible, reason, ...expected } = extension.preflight(env, cwd)
    requireDraft(eligible, 'Not an eligible production release.')
    production(expected)
    release = extension.readRelease(directory, expected, cwd)
    if (env.GITHUB_RUN_ATTEMPT !== '1') return report('Automatic upload skipped on rerun. Reconcile this version manually.')
    const name = resource(env.CWS_PUBLISHER_ID)
    const zip = readFileSync(join(directory, release.filename))
    const hash = createHash('sha256').update(zip).digest('hex')
    requireDraft(hash === release.sha256, 'ZIP changed after verification.')
    const verified = `${name}:${release.commit}:${hash}`
    if (command === 'verify') {
      await verifyPublished(release, zip, adapters)
      appendFileSync(env.GITHUB_ENV, `CWS_VERIFIED_BUILD=${verified}\n`)
      return 'Production ZIP matches GitHub.'
    }
    requireDraft(env.CWS_VERIFIED_BUILD === verified, 'Missing or mismatched GitHub verification. Check the original run.')
    return report(await uploadDraft(release, zip, { ...adapters, publisher: env.CWS_PUBLISHER_ID, token: env.CWS_ACCESS_TOKEN }))
  } catch (error) {
    const message = error instanceof DraftError ? error.message : command === 'upload'
      ? 'Pre-upload checks failed. No upload attempted. Check the release artifact and store connectivity.'
      : 'Release verification failed. Check the event, tag, production ZIP and checksum.'
    throw new Error(report(message))
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  runStore(...process.argv.slice(2, 4)).then(console.log).catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}
