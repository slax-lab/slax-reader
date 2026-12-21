import { createPrivateKey, sign } from 'node:crypto'

const API = 'https://api.appstoreconnect.apple.com/v1'
const EDITABLE = new Set(['PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY'])

const base64url = (value) => Buffer.from(value).toString('base64url')

export function appStoreConnectToken({ keyId, issuerId, privateKey, now = Date.now() }) {
  const header = base64url(JSON.stringify({ alg: 'ES256', kid: keyId, typ: 'JWT' }))
  const iat = Math.floor(now / 1000)
  const payload = base64url(JSON.stringify({ iss: issuerId, iat, exp: iat + 15 * 60, aud: 'appstoreconnect-v1' }))
  const signature = sign('sha256', Buffer.from(`${header}.${payload}`), { key: createPrivateKey(privateKey), dsaEncoding: 'ieee-p1363' })
  return `${header}.${payload}.${signature.toString('base64url')}`
}

// Attach the processed build to the editable App Store version. It never submits for review.
export async function selectBuild({ appId, version, buildNumber, token, fetch = globalThis.fetch }) {
  const call = async (path, init = {}) => {
    const response = await fetch(`${API}${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...init.headers } })
    if (!response.ok) throw new Error(`App Store Connect ${init.method ?? 'GET'} ${path.split('?')[0]} returned ${response.status}: ${(await response.text()).slice(0, 300)}`)
    return response.status === 204 ? null : response.json()
  }
  const versions = await call(`/apps/${appId}/appStoreVersions?filter[platform]=IOS&filter[versionString]=${encodeURIComponent(version)}&limit=5`)
  const target = versions.data.find((v) => EDITABLE.has(v.attributes.appStoreState ?? v.attributes.appVersionState))
  if (!target) throw new Error(`App Store version ${version} is not in an editable state`)
  const builds = await call(`/builds?filter[app]=${appId}&filter[version]=${encodeURIComponent(String(buildNumber))}&filter[preReleaseVersion.version]=${encodeURIComponent(version)}&limit=5`)
  const build = builds.data.find((b) => b.attributes.processingState === 'VALID' && !b.attributes.expired)
  if (!build) throw new Error(`build ${version} (${buildNumber}) is not processed and valid in App Store Connect`)
  await call(`/appStoreVersions/${target.id}/relationships/build`, { method: 'PATCH', body: JSON.stringify({ data: { type: 'builds', id: build.id } }) })
  return { versionId: target.id, buildId: build.id }
}
