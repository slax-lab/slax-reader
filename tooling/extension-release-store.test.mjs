import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { packageName, releaseIdentity } from './extension-release.mjs'
import { runStore, uploadDraft, verifyPublished } from './extension-release-store.mjs'

const manifest = { name: packageName, version: '1.17.11' }
const zip = Buffer.from([80, 75, 3, 4, 128, 255])
const release = {
  ...releaseIdentity({ manifest, branch: 'main', sha: 'a'.repeat(40) }),
  sha256: createHash('sha256').update(zip).digest('hex'),
  notes: { baseline: { tag: 'ext-v1.17.9', commit: 'b'.repeat(40) } }
}
const publisher = 'test-publisher'
const itemId = 'gdnhaajlomjkhahnmiijphnodkcfikfd'
const name = `publishers/${publisher}/items/${itemId}`
const statusUrl = `https://chromewebstore.googleapis.com/v2/${name}:fetchStatus`
const uploadUrl = `https://chromewebstore.googleapis.com/upload/v2/${name}:upload`
const published = (crxVersion = '1.17.9', deployPercentage = 100) => ({
  publishedItemRevisionStatus: { state: 'PUBLISHED', distributionChannels: [{ crxVersion, deployPercentage }] }
})
const ok = { uploadState: 'SUCCEEDED', crxVersion: release.version }

function github() {
  const bytes = [zip, Buffer.from(`${release.sha256}  ${release.filename}\n`)]
  const remote = {
    tag_name: release.tag, draft: false, prerelease: false,
    assets: [release.filename, 'SHA256SUMS'].map((name, id) => ({ id, name, state: 'uploaded', size: bytes[id].length }))
  }
  const tag = { object: { type: 'commit', sha: release.commit } }
  const latest = { ...manifest }
  const adapters = {
    request: async (path, options) => {
      assert.equal(options, undefined, 'GitHub is read-only')
      if (path === `/git/ref/tags/${release.tag}`) return tag
      if (path === `/releases/tags/${release.tag}`) return remote
      assert.equal(path, '/contents/apps/extension/package.json?ref=main')
      return { sha: 'c'.repeat(40), encoding: 'base64', content: Buffer.from(JSON.stringify(latest)).toString('base64') }
    },
    readAsset: async asset => bytes[asset.id]
  }
  return { adapters, bytes, remote, tag, latest }
}

test('only a matching stable release and production build pass; later unrelated commits are allowed', async () => {
  await verifyPublished(release, zip, github().adapters)
  for (const field of ['extensionId', 'profile', 'channel', 'tag', 'branch', 'repository']) {
    await assert.rejects(verifyPublished({ ...release, [field]: 'other' }, zip, github().adapters), /production/)
  }
  for (const mutate of [
    f => { f.tag.object.sha = 'd'.repeat(40) },
    f => { f.remote.prerelease = true },
    f => { f.remote.draft = true },
    f => { f.remote.tag_name = 'ext-v0.1.0' },
    f => { f.remote.assets.pop() },
    f => { f.remote.assets.push(f.remote.assets[0]) },
    f => { f.remote.assets[0].state = 'starter' },
    f => { f.bytes[0] = Buffer.alloc(zip.length) },
    f => { f.bytes[1] = Buffer.alloc(f.bytes[1].length) },
    f => { f.latest.version = '1.18.0' }
  ]) {
    const fixture = github()
    mutate(fixture)
    await assert.rejects(verifyPublished(release, zip, fixture.adapters), /tag conflict|GitHub|main/)
  }
})

function store(responses) {
  let elapsed = 0
  const calls = []
  const adapters = {
    publisher, token: 'synthetic', now: () => elapsed, sleep: async ms => { elapsed += ms },
    fetchImpl: async (url, options) => {
      calls.push(options.method)
      assert.equal(options.headers.Authorization, 'Bearer synthetic')
      assert.equal(options.redirect, 'error')
      if (options.method === 'POST') {
        assert.equal(url, uploadUrl)
        assert.equal(options.headers['Content-Type'], 'application/zip')
        assert.deepEqual(options.body, zip)
      } else {
        assert.equal(options.method, 'GET')
        assert.equal(url, statusUrl)
        assert.equal(options.body, undefined)
      }
      const response = responses.shift()
      assert.ok(response, 'unexpected request')
      if (response instanceof Error) throw response
      if (response instanceof Response) return response
      return Response.json({ itemId, name, ...response })
    }
  }
  return { adapters, calls, elapsed: () => elapsed }
}

const checkEnv = { GITHUB_REPOSITORY: release.repository, GITHUB_EVENT_NAME: 'push', GITHUB_REF: 'refs/heads/main', GITHUB_RUN_ATTEMPT: '1', CWS_PUBLISHER_ID: publisher, CWS_ACCESS_TOKEN: 'synthetic' }

test('check needs no artifact and only reports validated fields from one GET', async () => {
  for (const state of [undefined, null, 'PENDING_REVIEW', 'STAGED']) {
    const { calls, adapters } = store([{ ...published(), submittedItemRevisionStatus: state ? { state } : state, extra: 'private' }])
    const result = await runStore('check', undefined, { env: checkEnv, ...adapters })
    assert.deepEqual(calls, ['GET'])
    assert.ok(result.includes(itemId) && result.includes('1.17.9') && result.includes(state ?? 'none reported'))
    assert.doesNotMatch(result, /synthetic|private/)
  }
})

test('check fails closed on incorrect context, malformed responses and API failures', async () => {
  for (const override of [{ GITHUB_RUN_ATTEMPT: '2' }, { GITHUB_REF: 'refs/heads/beta' }, { GITHUB_EVENT_NAME: 'pull_request' }, { CWS_PUBLISHER_ID: '../bad' }, { CWS_ACCESS_TOKEN: '' }]) {
    const { calls, adapters } = store([])
    await assert.rejects(runStore('check', undefined, { env: { ...checkEnv, ...override }, ...adapters }))
    assert.deepEqual(calls, [])
  }
  for (const response of [new Error('private synthetic'), new Response('private', { status: 403 }), new Response('not JSON'), {},
    { ...published(), name: 'other' }, { ...published(), itemId: 'other' }, published('1.0\nprivate'),
    { ...published(), submittedItemRevisionStatus: { state: 'private' } }]) {
    const { calls, adapters } = store([response])
    await assert.rejects(runStore('check', undefined, { env: checkEnv, ...adapters }), error => !/private|synthetic/.test(error.message))
    assert.deepEqual(calls, ['GET'])
  }
})

test('a single binary upload follows the status check; no submission or listing writes', async () => {
  for (const before of [published(), published('1.17.10'), published('1.17.9.1')]) {
    const { calls, adapters } = store([before, ok])
    assert.match(await uploadDraft(release, zip, adapters), /Draft uploaded.*manually/)
    assert.deepEqual(calls, ['GET', 'POST'])
  }
})

test('configuration and identity failures prevent any store request', async () => {
  for (const invalid of [{ token: '' }, { publisher: '' }, { publisher: 'x/other' }, { publisher: 'bad\nvalue' }]) {
    const { adapters, calls } = store([])
    await assert.rejects(uploadDraft(release, zip, { ...adapters, ...invalid }), /authorization|CWS_PUBLISHER_ID/)
    assert.deepEqual(calls, [])
  }
})

test('outstanding drafts, submissions, stale versions and unrecognized states stop before upload', async () => {
  for (const before of [
    published('1.17.8'), published('1.17.11'), published('1.17.11.0'), published('1.18'), published('invalid'),
    published('1.17.65536'), published('1.17.9', 10), { publishedItemRevisionStatus: null },
    { itemId: 'other' }, { name: 'publishers/other/items/other' }, { takenDown: true }, { warned: true },
    { lastAsyncUploadState: 'IN_PROGRESS' }, { lastAsyncUploadState: 'UNKNOWN' },
    ...['PENDING_REVIEW', 'STAGED', 'UNKNOWN'].map(state => ({ submittedItemRevisionStatus: { state, distributionChannels: [{ crxVersion: '1.17.11' }] } }))
  ]) {
    const { adapters, calls } = store([{ ...published(), ...before }])
    await assert.rejects(uploadDraft(release, zip, adapters), /store|item|submission|upload|draft|published|rollout/i)
    assert.deepEqual(calls, ['GET'])
  }
})

test('after asynchronous acceptance only poll status; never infer a draft version from published data', async () => {
  const { adapters, calls } = store([
    { ...published(), lastAsyncUploadState: 'SUCCEEDED' }, { uploadState: 'IN_PROGRESS' },
    { lastAsyncUploadState: 'IN_PROGRESS' }, { lastAsyncUploadState: 'SUCCEEDED' }
  ])
  assert.match(await uploadDraft(release, zip, adapters), /not independently verified/)
  assert.deepEqual(calls, ['GET', 'POST', 'GET', 'GET'])
})

test('async success on the first poll completes even after an earlier success', async () => {
  const { adapters, calls, elapsed } = store([
    { ...published(), lastAsyncUploadState: 'SUCCEEDED' }, { uploadState: 'IN_PROGRESS' },
    ...Array(30).fill({ lastAsyncUploadState: 'SUCCEEDED' })
  ])
  assert.match(await uploadDraft(release, zip, adapters), /not independently verified/)
  assert.deepEqual(calls, ['GET', 'POST', 'GET'])
  assert.equal(elapsed(), 2000)
})

test('processing forever times out after five minutes and one POST', async () => {
  const { adapters, calls, elapsed } = store([
    { ...published(), lastAsyncUploadState: 'SUCCEEDED' }, { uploadState: 'IN_PROGRESS' },
    ...Array(30).fill({ lastAsyncUploadState: 'IN_PROGRESS' })
  ])
  await assert.rejects(uploadDraft(release, zip, adapters), /uncertain/)
  assert.equal(elapsed(), 300000)
  assert.equal(calls.filter(method => method === 'POST').length, 1)
})

test('rejections, unexpected responses and ambiguous uploads never replay the write', async () => {
  for (const responses of [
    [new Response('private server text', { status: 403 })], [new Error('connection lost')],
    [{ ...ok, itemId: 'other' }], [{ ...ok, crxVersion: '1.17.10' }], [{ uploadState: 'FAILED' }],
    [{ uploadState: 'IN_PROGRESS' }, {}], [{ uploadState: 'IN_PROGRESS' }, { lastAsyncUploadState: 'FAILED' }],
    [{ uploadState: 'IN_PROGRESS' }, { lastAsyncUploadState: 'SUCCEEDED', name: 'other' }]
  ]) {
    const { adapters, calls } = store([published(), ...responses])
    await assert.rejects(uploadDraft(release, zip, adapters), error => !/private server text|synthetic/.test(error.message))
    assert.equal(calls.filter(method => method === 'POST').length, 1)
  }
})
