import { exercisePasskeys } from './passkeySmoke'
import { createServer } from 'node:net'
import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { request as nodeRequest } from 'node:http'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, relative, resolve } from 'node:path'
import { createRequire } from 'node:module'
import { setTimeout as delay } from 'node:timers/promises'
import { Auth } from '../../src/utils/jwt'
import { Hashid } from '../../src/utils/hashids'
import { ROOT, localDevOptions } from '../../script/deploy/dev-local'
import { LocalResources } from './localResources'
import { prepareForkSmoke } from './forkSmoke'
import { startEmailRedisFixture } from './emailRedisFixture'

let httpPort = 8787

const localFetch = (url: string, options: RequestInit = {}) =>
  new Promise<Response>((done, reject) => {
    const target = new URL(url)
    assert.equal(target.origin, `http://localhost:${httpPort}`)
    const headers = Object.fromEntries(new Headers(options.headers).entries())
    const req = nodeRequest(
      {
        hostname: '127.0.0.1',
        port: httpPort,
        agent: false,
        path: target.pathname + target.search,
        method: options.method ?? 'GET',
        headers: { ...headers, host: `localhost:${httpPort}` },
        timeout: 10000
      },
      res => {
        const chunks: Buffer[] = []
        res.on('data', chunk => chunks.push(chunk))
        res.on('end', () => {
          try {
            const responseHeaders = new Headers()
            for (const [name, value] of Object.entries(res.headers)) {
              for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) responseHeaders.append(name, item)
            }
            const noBody = options.method === 'HEAD' || [204, 205, 304].includes(res.statusCode ?? 200)
            done(
              new Response(noBody ? null : Buffer.concat(chunks), {
                status: res.statusCode,
                headers: responseHeaders
              })
            )
          } catch (error) {
            reject(error)
          }
        })
        res.on('error', reject)
      }
    )
    req.on('error', reject)
    req.on('timeout', () => req.destroy(new Error('Local HTTP request timed out')))
    req.end(options.body)
  })

async function main() {
  const resources = new LocalResources()
  if (process.env.DOCKER_HOST) {
    assert.ok(process.env.DOCKER_HOST.startsWith('unix://'), 'Only a local Docker socket is allowed')
    resources.env.DOCKER_HOST = process.env.DOCKER_HOST
  }
  // macOS Unix socket paths are limited to 104 bytes; worktree paths can exceed it.
  const ipcTemp = mkdtempSync(resolve(tmpdir(), 'slax-http-'))
  resources.env.TMPDIR = ipcTemp
  const evidence: Record<string, unknown> = {}
  let worker: ChildProcess | undefined
  let workerLog = ''
  let forks: Awaited<ReturnType<typeof prepareForkSmoke>> | undefined
  let emailRedis: Awaited<ReturnType<typeof startEmailRedisFixture>> | undefined
  const state = resolve(resources.workspace, 'state')
  const coreConfig = resolve(resources.workspace, 'core.json')
  const edgeConfig = resolve(resources.workspace, 'edge.json')
  const aiConfig = resolve(resources.workspace, 'ai.json')
  const objectsConfig = resolve(resources.workspace, 'objects.json')
  const localPath = (path: string) => relative(resources.workspace, resolve(ROOT, path))
  mkdirSync(state)
  const d1Args = ['--config', coreConfig, '--local', '--env-file', resources.emptyEnv, '--persist-to', state]
  const d1 = (binding: string, sql: string) => {
    const output = resources.command('pnpm', ['exec', 'wrangler', 'd1', 'execute', binding, ...d1Args, '--command', sql, '--json'])
    const result = JSON.parse(output) as {
      success: boolean
      results: Record<string, unknown>[]
    }[]
    assert.ok(
      result.every(item => item.success),
      output
    )
    return result.flatMap(item => item.results)
  }
  const poll = async (check: () => boolean | Promise<boolean>, description: string) => {
    for (let i = 0; i < 60; i++) {
      if (await check()) return
      await delay(500)
    }
    throw new Error(`Timed out: ${description}`)
  }
  const request = async (label: string, path: string, options: RequestInit = {}) => {
    const response = await localFetch(`http://localhost:${httpPort}${path}`, {
      ...options,
      signal: AbortSignal.timeout(10000)
    })
    const body = (await response.json()) as {
      code: number
      data: any
      message?: string
    }
    evidence[label] = { status: response.status, body }
    console.log(`${label}: HTTP ${response.status} ${JSON.stringify(body)}`)
    return { status: response.status, body }
  }
  try {
    const newsletterDomain = process.env.NEWSLETTER_SMOKE_DOMAIN ?? 'newslettereader.slax.dev'
    assert.ok(['newslettereader.slax.dev', 'newslettereader.slax.com'].includes(newsletterDomain), 'Only isolated dev/production address formats may be simulated')
    // Optional offline Corepack cache seed contains only the public package-manager distribution.
    if (process.argv[2] === '--corepack-archive' && process.argv[3]) resources.command('corepack', ['install', '--global', '--cache-only', resolve(process.argv[3])])
    resources.command('pnpm', ['exec', 'wrangler', '--version'])
    httpPort = await new Promise<number>((resolve, reject) => {
      const server = createServer()
      server.once('error', reject)
      server.listen(0, '127.0.0.1', () => {
        const address = server.address()
        if (!address || typeof address === 'string') return reject(new Error('Cannot allocate HTTP test port'))
        server.close(error => (error ? reject(error) : resolve(address.port)))
      })
    })
    const pg = await resources.container('postgres:17-alpine')
    if (process.env.EMAIL_AUTH_HTTP_SMOKE === '1') emailRedis = await startEmailRedisFixture()
    for (const database of ['http_reader', 'http_logs']) resources.sql(pg.id, 'postgres', `CREATE DATABASE ${database};`)
    const url = (database: string) => `postgresql://postgres:isolated@127.0.0.1:${pg.port}/${database}`
    const vars = {
      RUN_ENV: 'development',
      RUN_TYPE: 'dev',
      NEWSLETTER_DOMAIN: newsletterDomain,
      IMAGER_CHECK_DIGST_SALT: 'isolated-newsletter-images',
      JWT_ALGORITHMS: 'HS256',
      JWT_EXPIRES: '3600',
      JWT_ISSUER: 'isolated-http-smoke',
      JWT_SECRET_TEXT: randomUUID() + randomUUID(),
      DIAGNOSTIC_DOWNLOAD_SECRET: randomUUID() + randomUUID(),
      HASH_IDS_SALT: randomUUID(),
      EDGE_SHARED_SECRET: randomUUID(),
      FRONT_END_URL: 'https://reader.smoke.invalid',
      BACKEND_API_PREFIX: `http://localhost:${httpPort}`,
      IMAGE_PREFIX: `http://localhost:${httpPort}`,
      PROXY_IMAGE_PREFIX: `http://localhost:${httpPort}`,
      ...(process.env.FORK_SMOKE === '1' ? { RESEND_API_KEY: 'fixture-only' } : {}),
      ...(emailRedis
        ? {
            RESEND_API_KEY: 'fixture-only',
            UPSTASH_REDIS_REST_URL: emailRedis.url,
            UPSTASH_REDIS_REST_TOKEN: 'fixture-only'
          }
        : {})
    }
    const shared = {
      tsconfig: localPath('apps/api/tsconfig.json'),
      compatibility_date: '2025-05-05',
      compatibility_flags: ['nodejs_compat_v2', 'global_fetch_strictly_public'],
      vars,
      rules: [{ type: 'CompiledWasm', globs: ['**/*.wasm'], fallthrough: true }]
    }
    const names = { core: `root-tooling-${httpPort}-core`, edge: `root-tooling-${httpPort}-edge`, ai: `root-tooling-${httpPort}-ai`, objects: `root-tooling-${httpPort}-objects` }
    const data = {
      hyperdrive: [
        {
          binding: 'HYPERDRIVE',
          id: '00000000000000000000000000000002',
          localConnectionString: url('http_reader')
        },
        {
          binding: 'HYPERDRIVE_LOGS',
          id: '00000000000000000000000000000003',
          localConnectionString: url('http_logs')
        }
      ],
      d1_databases: [
        {
          binding: 'DB',
          database_name: 'http-reader',
          database_id: '00000000-0000-0000-0000-000000000001',
          migrations_dir: localPath('apps/api/prisma/d1_migrations')
        },
        {
          binding: 'DB_FULLTEXT',
          database_name: 'http-fulltext',
          database_id: '00000000-0000-0000-0000-000000000002',
          migrations_dir: localPath('apps/api/prisma/d1_migrations/fulltext')
        }
      ],
      kv_namespaces: [{ binding: 'KV', id: '00000000000000000000000000000001' }]
    }
    const objectBindings = [
      { name: 'WEBSOCKET_SERVER', class_name: 'SlaxWebSocketServer' },
      { name: 'SLAX_JIEBA', class_name: 'SlaxJieba' }
    ]
    const write = (file: string, config: Record<string, unknown>) => writeFileSync(file, JSON.stringify({ ...shared, ...config }, null, 2))
    write(coreConfig, {
      ...data,
      name: names.core,
      main: localPath('apps/api/test/runtime/diagnosticWorker.ts'),
      r2_buckets: [
        { binding: 'OSS', bucket_name: 'http-reader' },
        { binding: 'DIAGNOSTICS', bucket_name: 'http-diagnostics' }
      ],
      workflows: [{ binding: 'CRAWL_WORKFLOW', name: 'fork-smoke-crawl', class_name: 'CrawlWorkflow' }],
      durable_objects: { bindings: objectBindings.map(binding => ({ ...binding, script_name: names.objects })) }
    })
    write(aiConfig, { ...data, name: names.ai, main: localPath('apps/api/src/entry/ai/index.ts'), r2_buckets: [{ binding: 'OSS', bucket_name: 'http-reader' }] })
    write(objectsConfig, {
      name: names.objects,
      main: localPath('apps/api/src/entry/objects/index.ts'),
      d1_databases: data.d1_databases.slice(0, 1),
      hyperdrive: data.hyperdrive.slice(0, 1),
      r2_buckets: [{ binding: 'OSS', bucket_name: 'http-reader' }],
      durable_objects: { bindings: objectBindings },
      migrations: [{ tag: 'objects-v1', new_sqlite_classes: objectBindings.map(binding => binding.class_name) }]
    })
    write(edgeConfig, {
      name: names.edge,
      main: localPath('apps/api/src/entry/edge/index.ts'),
      r2_buckets: [{ binding: 'OSS', bucket_name: 'http-reader' }],
      services: [
        { binding: 'CORE', service: names.core },
        { binding: 'AIGC', service: names.ai }
      ],
      ratelimits: [{ name: 'BOOKMARK_ADD_RATE_LIMITER', namespace_id: '1001', simple: { limit: 30, period: 60 } }]
    })
    const pgStatus = await resources.migrate('migrate-pgsql', url('http_reader'), 'pgsql')
    const logsStatus = await resources.migrate('migrate-logs', url('http_logs'), 'logs')
    const d1Statuses = []
    for (const binding of ['DB', 'DB_FULLTEXT'])
      d1Statuses.push(await resources.run(`migrate-${binding}`, 'pnpm', ['exec', 'wrangler', 'd1', 'migrations', 'apply', binding, ...d1Args]))
    evidence.migrations = { pgsql: pgStatus, logs: logsStatus, d1: d1Statuses }
    assert.ok(
      [pgStatus, logsStatus, ...d1Statuses].every(status => status === 0),
      'Historical migrations failed; HTTP CRUD is blocked, never substitute db push or omit migrations'
    )
    resources.sql(
      pg.id,
      'http_reader',
      `
      INSERT INTO sr_user (id,email,name,last_login_at,created_at) VALUES (1,'saver@smoke.invalid','Saver',now(),now()),(2,'owner@smoke.invalid','Owner',now(),now());
      SELECT setval(pg_get_serial_sequence('sr_user','id'),2);
      INSERT INTO sr_bookmark (id,title,target_url,host_url,status,created_at,updated_at,published_at) VALUES (1,'Isolated HTTP source','https://example.invalid/http-source','example.invalid','success',now(),now(),now());
      SELECT setval(pg_get_serial_sequence('sr_bookmark','id'),1);
      INSERT INTO sr_user_bookmark (user_id,bookmark_id,updated_at) VALUES (2,1,now());
      INSERT INTO sr_bookmark_share (user_id,bookmark_id,share_code) VALUES (2,1,'SmokeA1');
    `
    )
    if (process.env.FORK_SMOKE === '1') forks = await prepareForkSmoke(resources, pg.id, state, url('http_reader'), names.edge)
    const token = await new Auth(vars as Env).sign({
      id: String(new Hashid(vars as Env).encodeId(1)),
      email: 'saver@smoke.invalid',
      lang: 'en'
    })
    const previousDiagnosticFixture = process.env.SLAX_API_DIAGNOSTIC_HTTP_FIXTURE
    process.env.SLAX_API_DIAGNOSTIC_HTTP_FIXTURE = '1'
    let options: ReturnType<typeof localDevOptions>
    try {
      options = localDevOptions([
        '--edge-config',
        edgeConfig,
        '--core-config',
        coreConfig,
        '--ai-config',
        aiConfig,
        '--objects-config',
        objectsConfig,
        '--state',
        state,
        '--env-file',
        resources.emptyEnv,
        '--port',
        String(httpPort)
      ])
    } finally {
      if (previousDiagnosticFixture === undefined) delete process.env.SLAX_API_DIAGNOSTIC_HTTP_FIXTURE
      else process.env.SLAX_API_DIAGNOSTIC_HTTP_FIXTURE = previousDiagnosticFixture
    }
    // Run the installed CLI directly: the guarded launcher uses a second, empty Corepack home.
    const wranglerManifest = createRequire(import.meta.url).resolve('wrangler/package.json')
    const wrangler = JSON.parse(readFileSync(wranglerManifest, 'utf8')) as { bin: { wrangler: string } }
    worker = spawn(process.execPath, [resolve(dirname(wranglerManifest), wrangler.bin.wrangler), ...options.args.slice(2)], {
      cwd: options.cwd,
      env: { ...options.env, TMPDIR: ipcTemp },
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe']
    })
    if (worker.pid) resources.ownProcessGroup(worker.pid)
    worker.stdout?.on('data', chunk => {
      workerLog += chunk
    })
    worker.stderr?.on('data', chunk => {
      workerLog += chunk
    })
    worker.on('error', error => {
      workerLog += String(error)
    })
    await poll(async () => {
      if (worker!.exitCode !== null) throw new Error(`Worker exited: ${workerLog}`)
      try {
        const response = await localFetch(`http://localhost:${httpPort}/v1/bookmark/list?page=1&size=20`)
        if (response.status === 401) {
          evidence.readiness = 'ready'
          return true
        }
        evidence.readiness = {
          status: response.status,
          body: await response.text()
        }
        return false
      } catch (error) {
        evidence.readiness = String(error)
        return false
      }
    }, 'local Edge ready')
    let coreReady = 0
    await poll(async () => {
      try {
        const response = await localFetch(`http://localhost:${httpPort}/v1/bookmark/list?page=1&size=20`, { headers: { Authorization: `Bearer ${token}` } })
        const data = (await response.json()) as { code?: number }
        coreReady = response.status === 200 && data.code === 200 ? coreReady + 1 : 0
        if (coreReady < 3) await delay(500)
        return coreReady >= 3
      } catch {
        coreReady = 0
        return false
      }
    }, 'authenticated Core database ready')
    if (emailRedis) {
      const authCall = async (
        path: string,
        body?: object,
        bearer?: string,
        runType: 'dev' | 'beta' | 'prod' = 'dev',
        deviceId = 'email-http-smoke',
        languageHeaders?: Record<string, string>
      ) => {
        const response = await localFetch(`http://localhost:${httpPort}${path}`, {
          method: body ? 'POST' : 'GET',
          headers: {
            'Content-Type': 'application/json',
            'X-Fixture-Email-Run-Type': runType,
            'X-Device-ID': deviceId,
            ...languageHeaders,
            ...(bearer ? { Authorization: `Bearer ${bearer}` } : {})
          },
          body: body ? JSON.stringify(body) : undefined
        })
        return response.json() as Promise<{ code: number; data: any }>
      }
      const prove = async (
        purpose: 'login' | 'bind',
        email: string,
        bearer?: string,
        runType: 'dev' | 'beta' | 'prod' = 'dev',
        deviceId = 'email-http-smoke',
        languageHeaders?: Record<string, string>
      ) => {
        const sent = await authCall('/v1/user/email/send', { email, purpose }, bearer, runType, deviceId, languageHeaders)
        assert.equal(sent.code, 200, JSON.stringify(sent))
        const { request_id } = sent.data
        const fixture = await localFetch(`http://localhost:${httpPort}/__fixture/email-code?id=${request_id}`, { headers: { Authorization: `Bearer ${token}` } })
        const code = await fixture.json()
        assert.match(String(code), /^\d{6}$/)
        const proof = { type: 'email', email, request_id, code }
        return purpose === 'login'
          ? authCall('/v1/user/login', proof, bearer, runType, deviceId, languageHeaders)
          : authCall('/v1/user/setting', { key: 'bind_login_identity', value: proof }, bearer, runType, deviceId)
      }
      const userInfo = '/v1/user/userinfo'
      assert.equal((await authCall(userInfo)).code, 401)
      assert.equal((await authCall('/v1/user/email/send', { email: 'owner@smoke.invalid', purpose: 'bind' })).code, 401)
      assert.equal((await authCall('/v1/user/setting', { key: 'bind_login_identity', value: { type: 'email' } })).code, 401)
      assert.deepEqual(await authCall('/v1/user/setting', { key: 'lang', value: 'en' }, token), { code: 200, data: 'ok', message: 'ok' })
      const initialInfo = (await authCall(userInfo, undefined, token)).data
      assert.ok(Array.isArray(initialInfo.platform))
      assert.equal('login_identities' in initialInfo, false)
      const provider = await authCall('/v1/user/bind_link', { platform: 'google', client_platform: 'web' }, token)
      assert.equal(provider.code, 200)
      assert.equal(provider.data.type, 'google')
      assert.match(provider.data.state, /^link\./)
      assert.match(provider.data.nonce, /^[0-9a-f]{64}$/)
      const invalidCallback = await authCall(
        '/v1/user/setting',
        {
          key: 'bind_login_identity',
          value: { type: 'google', platform: 'web', state: provider.data.state, code: 'fixture-code', redirect_uri: 'https://attacker.invalid/auth' }
        },
        token
      )
      assert.equal(invalidCallback.data, 'ERROR_PARAM')
      assert.equal((await prove('login', 'owner@smoke.invalid')).data, 'EMAIL_AUTH_USE_EXISTING_LOGIN')
      const ownerToken = await new Auth(vars as Env).sign({
        id: String(new Hashid(vars as Env).encodeId(2)),
        email: 'owner@smoke.invalid',
        lang: 'en'
      })
      for (const runType of ['beta', 'prod'] as const) {
        const binding = await prove('bind', 'rollout-owner@smoke.invalid', ownerToken, runType)
        assert.equal(binding.code, 200)
        assert.deepEqual(binding.data, { email: 'rollout-owner@smoke.invalid' })
        const info = (await authCall(userInfo, undefined, ownerToken, runType)).data
        assert.equal(info.platform.find((item: { platform: string }) => item.platform === 'mail').user_name, 'rollout-owner@smoke.invalid')
      }
      assert.deepEqual((await prove('bind', 'saver@smoke.invalid', token)).data, { email: 'saver@smoke.invalid' })
      const chinesePage = { 'X-CLIENT-TYPE': 'web', 'X-CLIENT-LOCALE': 'zh', 'Accept-Language': 'en-US,en;q=0.9' }
      const returning = await prove('login', 'Saver@SMOKE.INVALID', undefined, 'dev', 'email-http-smoke', chinesePage)
      assert.equal(returning.code, 200)
      assert.equal(returning.data.user_id, String(new Hashid(vars as Env).encodeId(1)))
      assert.equal(returning.data.is_new_user, false)
      assert.equal((await authCall(userInfo, undefined, returning.data.token)).data.lang, 'en')
      const fresh = await prove('login', 'new-reader@smoke.invalid', undefined, 'dev', 'email-http-smoke', chinesePage)
      assert.equal(fresh.code, 200)
      assert.equal(fresh.data.is_new_user, true)
      const freshInfo = (await authCall(userInfo, undefined, fresh.data.token)).data
      assert.equal(freshInfo.lang, 'zh')
      assert.equal(freshInfo.platform.find((item: { platform: string }) => item.platform === 'mail').user_name, 'new-reader@smoke.invalid')
      const browserFallback = await prove('login', 'browser-locale@smoke.invalid', undefined, 'dev', 'email-http-smoke', {
        'X-CLIENT-TYPE': 'web',
        'X-CLIENT-LOCALE': 'fr',
        'Accept-Language': 'fr-FR, en-US;q=0.3, zh-CN;q=0.8'
      })
      assert.equal(browserFallback.code, 200)
      assert.equal((await authCall(userInfo, undefined, browserFallback.data.token)).data.lang, 'zh')
      const linkCall = (path: string, body?: object, bearer?: string, languageHeaders?: Record<string, string>) =>
        authCall(path, body, bearer, 'dev', 'email-link-http-smoke', languageHeaders)
      for (const first of ['link', 'code']) {
        const email = `link-${first}@smoke.invalid`
        const sent = await linkCall('/v1/user/email/send', { email }, undefined, chinesePage)
        assert.equal(sent.code, 200)
        assert.deepEqual(Object.keys(sent.data).sort(), ['expires_in', 'request_id', 'resend_after'])
        const messageResponse = await localFetch(`http://localhost:${httpPort}/__fixture/email-message?id=${sent.data.request_id}`, {
          headers: { Authorization: `Bearer ${token}` }
        })
        const message = (await messageResponse.json()) as { code: string; link: string }
        const url = new URL(message.link)
        assert.equal(url.origin, vars.FRONT_END_URL)
        assert.equal(url.pathname, '/email-login')
        assert.equal(url.search, '')
        const params = new URLSearchParams(url.hash.slice(1))
        const linkProof = { type: 'email_link', email, request_id: sent.data.request_id, token: params.get('token') }
        const codeProof = { type: 'email', email, request_id: sent.data.request_id, code: message.code }
        const result = await linkCall('/v1/user/login', first === 'link' ? linkProof : codeProof, undefined, { ...chinesePage, 'X-CLIENT-LOCALE': 'en' })
        assert.equal(result.code, 200, JSON.stringify(result))
        assert.equal(result.data.login_type, 'email')
        const info = await linkCall('/v1/user/userinfo', undefined, result.data.token)
        assert.equal(info.data.lang, 'zh')
        assert.equal(info.data.platform.find((item: { platform: string }) => item.platform === 'mail').user_name, email)
        const replay = await linkCall('/v1/user/login', first === 'link' ? codeProof : linkProof)
        assert.notEqual(replay.code, 200)
      }
      evidence.emailLinks =
        'real Core HTTP/DI/PostgreSQL/Redis: normalized fragment mail, /login email_link account creation and mail binding, OTP/link mutual consumption, unchanged send response; Resend is a local capture adapter'
      evidence.registrationLocale = 'Chinese page locale persisted through email code and cross-page link; ordered browser fallback and existing preference verified via the authenticated profile'
      const internalEmail = 'Internal-Reader@INTERNAL.INVALID'
      const internalSent = await authCall('/v1/user/email/send', {
        email: internalEmail
      })
      assert.equal(internalSent.code, 200)
      assert.deepEqual(Object.keys(internalSent.data).sort(), ['expires_in', 'request_id', 'resend_after'])
      let internalCode: string | undefined
      await poll(() => {
        internalCode = /\[Email login\] email=Internal-Reader@INTERNAL\.INVALID code=(\d{6})/.exec(workerLog)?.[1]
        return Boolean(internalCode)
      }, 'internal email code in Worker logs')
      const undelivered = await localFetch(`http://localhost:${httpPort}/__fixture/email-code?id=${internalSent.data.request_id}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
      assert.equal(await undelivered.json(), null)
      const internalProof = {
        type: 'email',
        email: internalEmail,
        request_id: internalSent.data.request_id,
        code: internalCode
      }
      const internalLogin = await authCall('/v1/user/login', internalProof)
      assert.equal(internalLogin.code, 200)
      const internalInfo = (await authCall(userInfo, undefined, internalLogin.data.token)).data
      assert.equal(internalInfo.platform.find((item: { platform: string }) => item.platform === 'mail').user_name, internalEmail)
      assert.equal((await authCall('/v1/user/login', internalProof)).data, 'EMAIL_VERIFY_CODE_ERROR')
      const internalLinkEmail = 'internal-link@internal.invalid'
      const internalLinkSent = await authCall('/v1/user/email/send', { email: internalLinkEmail }, undefined, 'beta')
      assert.equal(internalLinkSent.code, 200)
      const internalLinkPattern = /\[Email login\] email=internal-link@internal\.invalid code=(\d{6}) link=(\S+)/
      await poll(() => internalLinkPattern.test(workerLog), 'internal login link in Worker logs')
      const internalLink = internalLinkPattern.exec(workerLog)!
      const internalParams = new URLSearchParams(new URL(internalLink[2]).hash.slice(1))
      const internalLinkProof = { type: 'email_link', email: internalParams.get('email'), request_id: internalParams.get('request_id'), token: internalParams.get('token') }
      const internalLinkLogin = await authCall('/v1/user/login', internalLinkProof, undefined, 'beta')
      assert.equal(internalLinkLogin.code, 200)
      assert.equal((await authCall('/v1/user/login', internalLinkProof, undefined, 'beta')).data, 'EMAIL_VERIFY_CODE_ERROR')
      const internalCodeProof = { type: 'email', email: internalLinkEmail, request_id: internalLinkSent.data.request_id, code: internalLink[1] }
      assert.equal((await authCall('/v1/user/login', internalCodeProof, undefined, 'beta')).data, 'EMAIL_VERIFY_CODE_ERROR')
      evidence.internalEmailLogin = 'code and link read from Worker logs; no provider delivery; existing login/binding succeeded; link replay and consumed code rejected'
      evidence.passkeys = await exercisePasskeys(authCall, query => resources.sql(pg.id, 'http_reader', query), token, ownerToken, vars.FRONT_END_URL)
      evidence.emailAuthentication =
        'binding API works in dev, beta, and prod; user information returns login methods through the platform list; legacy sign-in guidance, existing-account login, and new-account session'
    }
    for (const origin of [vars.FRONT_END_URL, vars.FRONT_END_URL + '.attacker.invalid']) {
      const response = await localFetch(`http://localhost:${httpPort}/events`, {
        method: 'OPTIONS',
        headers: { Origin: origin }
      })
      assert.equal(response.status, 204)
      assert.equal(response.headers.get('Access-Control-Allow-Credentials'), origin === vars.FRONT_END_URL ? 'true' : null)
      assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin === vars.FRONT_END_URL ? origin : '*')
    }
    evidence.customFrontendCors = 'exact configured origin allowed; attacker suffix rejected'
    const secondToken = await new Auth(vars as Env).sign({
      id: String(new Hashid(vars as Env).encodeId(2)),
      email: 'owner@smoke.invalid',
      lang: 'en'
    })
    const secondHeaders = {
      Authorization: `Bearer ${secondToken}`,
      'Content-Type': 'application/json'
    }
    for (const [path, body] of [
      ['/v1/user/setting', { key: 'account', value: 'DaGuAnG' }],
      ['/v1/user/setting/enable', { key: 'lab:newsletter' }]
    ] as const) {
      assert.equal(
        (
          await request('second-user-setup-' + body.key, path, {
            method: 'POST',
            headers: secondHeaders,
            body: JSON.stringify(body)
          })
        ).body.code,
        200
      )
    }
    let daguangAddress = await request('daguang-address-GET', '/v1/user/newsletter_address', { headers: secondHeaders })
    assert.equal(daguangAddress.body.code, 200)
    assert.equal(daguangAddress.body.data.status, 'invalid_account')
    assert.equal(resources.sql(pg.id, 'http_reader', 'SELECT account FROM sr_user WHERE id=2'), 'DaGuAnG')
    const repaired = await request('daguang-case-repair', '/v1/user/setting', {
      method: 'POST',
      headers: secondHeaders,
      body: JSON.stringify({ key: 'account', value: 'daguang' })
    })
    assert.equal(repaired.body.code, 200)
    daguangAddress = await request('daguang-address-repaired', '/v1/user/newsletter_address', { headers: secondHeaders })
    assert.equal(daguangAddress.body.data.status, 'not_provisioned')
    assert.equal(resources.sql(pg.id, 'http_reader', "SELECT count(*) FROM sr_platform_bind WHERE platform='newsletter'"), '0')
    assert.equal(
      (
        await request('daguang-address-confirm', '/v1/user/setting/enable', {
          method: 'POST',
          headers: secondHeaders,
          body: JSON.stringify({ key: 'lab:newsletter', newsletter_address: `feed+daguang@${newsletterDomain}` })
        })
      ).body.code,
      200
    )
    const confirmedDaguang = await request('daguang-address-confirmed', '/v1/user/newsletter_address', { headers: secondHeaders })
    assert.equal(confirmedDaguang.body.data.address, `feed+daguang@${newsletterDomain}`)
    const rejectionEvidence = []
    for (const to of [
      `feed@${newsletterDomain}`,
      `feed+@${newsletterDomain}`,
      `daguang@${newsletterDomain}`,
      `r+daguang@${newsletterDomain}`,
      `feed+daguang+extra@${newsletterDomain}`,
      `feed+unknown@${newsletterDomain}`,
      'daguang@slax.app',
      'feed+daguang@slax.dev',
      `feed+daguang@${newsletterDomain}.attacker.test`
    ]) {
      const rejected = await localFetch(`http://localhost:${httpPort}/cdn-cgi/local/email?from=sender%40example.com&to=${encodeURIComponent(to)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'message/rfc822' },
        body: 'From: Sender <sender@example.com>\r\nMessage-ID: <invalid-envelope-smoke@example.com>\r\nSubject: Envelope policy\r\n\r\nNot a Newsletter recipient.'
      })
      const body = await rejected.text()
      assert.equal(rejected.status, 400, body)
      assert.ok(body.includes('Newsletter delivery is not available for this message.'), body)
      rejectionEvidence.push({ to, status: rejected.status })
    }
    assert.equal(resources.sql(pg.id, 'http_reader', 'SELECT count(*) FROM sr_newsletter_feed'), '0')
    evidence.envelopePolicy = rejectionEvidence
    evidence.businessAddressPolicy = 'feed+daguang is eligible in the Newsletter subdomain; existing root business mail is outside its namespace'
    // Exercise actual Edge email dispatch, generated DI/router, Prisma transactions and local R2.
    const mailHeaders = { Authorization: `Bearer ${token}` }
    for (const account of ['Reader.Mixed', '读者Reader']) {
      const ordinary = await request('ordinary-reader-account', '/v1/user/setting', {
        method: 'POST',
        headers: { ...mailHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'account', value: account })
      })
      assert.equal(ordinary.body.code, 200)
      assert.equal(resources.sql(pg.id, 'http_reader', 'SELECT account FROM sr_user WHERE id=1'), account)
    }
    evidence.readerAccountPolicy = 'ordinary settings retain spelling and format; Newsletter validates only first issuance'
    assert.equal(
      (
        await request('newsletter-account', '/v1/user/setting', {
          method: 'POST',
          headers: { ...mailHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: 'account', value: 'newslettersmoke' })
        })
      ).body.code,
      200
    )
    assert.equal(
      (
        await request('newsletter-enable', '/v1/user/setting/enable', {
          method: 'POST',
          headers: { ...mailHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: 'lab:newsletter' })
        })
      ).body.code,
      200
    )
    let address = await request('newsletter-address', '/v1/user/newsletter_address', { headers: mailHeaders })
    assert.equal(address.body.data.status, 'not_provisioned')
    const confirmationHeaders = { ...mailHeaders, 'Content-Type': 'application/json' }
    const changed = await request('newsletter-stale-confirmation', '/v1/user/setting/enable', {
      method: 'POST',
      headers: confirmationHeaders,
      body: JSON.stringify({ key: 'lab:newsletter', newsletter_address: `feed+stale01@${newsletterDomain}` })
    })
    assert.equal(changed.body.data.error, 'address_changed')
    assert.equal(resources.sql(pg.id, 'http_reader', "SELECT count(*) FROM sr_platform_bind WHERE platform='newsletter' AND user_id=1"), '0')
    assert.equal(
      (
        await request('newsletter-confirm-address', '/v1/user/setting/enable', {
          method: 'POST',
          headers: confirmationHeaders,
          body: JSON.stringify({ key: 'lab:newsletter', newsletter_address: `feed+newslettersmoke@${newsletterDomain}` })
        })
      ).body.code,
      200
    )
    address = await request('newsletter-address-confirmed', '/v1/user/newsletter_address', { headers: mailHeaders })
    assert.equal(address.body.data.address, `feed+newslettersmoke@${newsletterDomain}`)
    assert.equal(
      resources.sql(pg.id, 'http_reader', "SELECT platform_id||':'||user_name FROM sr_platform_bind WHERE platform='newsletter' AND user_id=1"),
      'newslettersmoke:newslettersmoke'
    )
    const inlineImage = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jz1kAAAAASUVORK5CYII='
    const rawMail =
      'From: Smoke Weekly <weekly@example.com>\r\nTo: ignored@other.example\r\nSubject: Newsletter runtime smoke\r\nMessage-ID: <newsletter-runtime-smoke@example.com>\r\nContent-Type: multipart/related; boundary=mailpart\r\n\r\n' +
      '--mailpart\r\nContent-Type: text/html; charset=utf-8; name=body.html\r\nContent-Disposition: inline; filename=body.html\r\n\r\n<p>Runtime newsletter body</p><script>throw 1</script><img src="cid:part">\r\n' +
      '--mailpart\r\nContent-Type: image/png\r\nContent-ID: <part>\r\nContent-Transfer-Encoding: base64\r\n\r\n' +
      inlineImage +
      '\r\n--mailpart\r\nContent-Type: application/pdf\r\nContent-Disposition: attachment; filename="large.pdf"\r\nContent-Transfer-Encoding: base64\r\n\r\n' +
      Buffer.alloc(8 * 1024 * 1024, 65).toString('base64') +
      '\r\n--mailpart--'

    for (let repeat = 0; repeat < 2; repeat++) {
      const response = await localFetch(
        `http://localhost:${httpPort}/cdn-cgi/local/email?from=bounce%40example.com&to=${encodeURIComponent((repeat ? 'feed+newslettersmoke@' : 'FeEd+NeWsLeTtErSmOkE@') + newsletterDomain)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'message/rfc822' },
          body: rawMail
        }
      )
      assert.equal(response.status, 200, await response.text())
    }
    await poll(() => resources.sql(pg.id, 'http_reader', "SELECT count(*) FROM sr_newsletter_feed WHERE state='ready'") === '1', 'newsletter publication')
    const emlFile = resolve(resources.workspace, 'synthetic-newsletter.eml')
    writeFileSync(emlFile, rawMail)
    assert.equal(
      await resources.run('newsletter-eml-replay', 'pnpm', [
        'newsletter:test',
        '--mode',
        'deliver',
        '--eml',
        emlFile,
        '--edge',
        `http://localhost:${httpPort}`,
        '--to',
        `feed+newslettersmoke@${newsletterDomain}`,
        '--repeat',
        '2'
      ]),
      0
    )
    assert.equal(resources.sql(pg.id, 'http_reader', 'SELECT count(*) FROM sr_newsletter_feed'), '1')

    const feed = await request('newsletter-feed', '/v1/feed/entries', {
      headers: mailHeaders
    })
    assert.equal(feed.body.data.items.length, 1)
    assert.equal(feed.body.data.items[0].kind, 'newsletter')
    const entryId = feed.body.data.items[0].id
    const detail = await request('newsletter-body', `/v1/feed/entries/${entryId}`, { headers: mailHeaders })
    assert.ok(detail.body.data.content_html.includes('Runtime newsletter body'))
    assert.ok(!/script|cid:/.test(detail.body.data.content_html))
    assert.ok(detail.body.data.content_html.includes('data:image/png;base64,' + inlineImage))
    assert.ok(detail.body.data.content_html.includes('large.pdf'))
    assert.ok(detail.body.data.content_html.length < 5000, 'Ordinary attachment bytes must not enter the stored Feed body')
    assert.ok(workerLog.includes('newsletter.receive') && workerLog.includes('total_ms') && workerLog.includes('cleanup'))
    const subscriptions = await request('newsletter-sources', '/v1/feed/subscriptions', { headers: mailHeaders })
    assert.equal(subscriptions.body.data.items[0].kind, 'newsletter')
    const secondDelivery = await localFetch(
      `http://localhost:${httpPort}/cdn-cgi/local/email?from=bounce%40example.com&to=${encodeURIComponent('feed+daguang@' + newsletterDomain)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'message/rfc822' },
        body: rawMail.replace('newsletter-runtime-smoke@example.com', 'newsletter-runtime-second@example.com').replace('Runtime newsletter body', 'Second reader private body')
      }
    )
    assert.equal(secondDelivery.status, 200, await secondDelivery.text())
    await poll(() => resources.sql(pg.id, 'http_reader', "SELECT count(*) FROM sr_newsletter_feed WHERE state='ready'") === '2', 'second reader publication')
    const secondFeed = await request('second-user-feed', '/v1/feed/entries', { headers: secondHeaders })
    assert.equal(secondFeed.body.data.items.length, 1)
    assert.notEqual(secondFeed.body.data.items[0].id, entryId)
    const secondBody = await request('second-user-body', `/v1/feed/entries/${secondFeed.body.data.items[0].id}`, { headers: secondHeaders })
    assert.ok(secondBody.body.data.content_html.includes('Second reader private body'))
    assert.ok(!secondBody.body.data.content_html.includes('Runtime newsletter body'))
    assert.equal((await request('second-user-denied-first-body', `/v1/feed/entries/${entryId}`, { headers: secondHeaders })).body.code, 404)
    const savePath = `/v1/feed/entries/${encodeURIComponent(entryId)}/save`
    const saveInit = { method: 'POST', headers: mailHeaders }
    assert.equal((await request('foreign-newsletter-save', savePath, { ...saveInit, headers: secondHeaders })).body.code, 404)
    const saved = await request('newsletter-save', savePath, saveInit)
    assert.equal(saved.body.code, 200)
    assert.equal(saved.body.data.result, 'created')
    assert.equal(saved.body.data.processing_status, 'ready')
    const savedUuid = saved.body.data.bookmark_user_uuid
    const savedId = Number(resources.sql(pg.id, 'http_reader', `SELECT bookmark_id FROM sr_user_bookmark WHERE uuid='${savedUuid}'`))
    assert.equal(resources.sql(pg.id, 'http_reader', `SELECT count(*) FROM sr_bookmark_share WHERE bookmark_id=${savedId} AND user_id=1`), '0')
    assert.equal(resources.sql(pg.id, 'http_reader', `SELECT count(*) FROM sr_bookmark b JOIN sr_newsletter_feed n ON n.content_key=b.content_key WHERE b.id=${savedId}`), '0')
    assert.equal((await request('newsletter-save-repeat', savePath, saveInit)).body.data.bookmark_user_uuid, savedUuid)
    assert.equal(d1('DB_FULLTEXT', `SELECT count(*) AS n FROM slax_bookmark_raw WHERE bookmark_id=${savedId}`)[0].n, 1)
    const indexedMail = d1('DB_FULLTEXT', `SELECT raw_content,content FROM slax_bookmark_raw WHERE bookmark_id=${savedId}`)[0]
    assert.ok(String(indexedMail.raw_content).includes('Runtime newsletter body'))
    assert.ok(String(indexedMail.content).toLowerCase().includes('runtime'))
    assert.equal(
      d1(
        'DB_FULLTEXT',
        `SELECT count(*) AS n FROM slax_fts_bookmark JOIN slax_bookmark_raw r ON r.id=slax_fts_bookmark.rowid WHERE slax_fts_bookmark MATCH 'content:runtime' AND r.bookmark_id=${savedId}`
      )[0].n,
      1
    )

    const beforeInternalPut = resources.sql(pg.id, 'http_reader', `SELECT status||'|'||content_key FROM sr_bookmark WHERE id=${savedId}`)
    const internalPut = await request('newsletter-internal-create-put', '/v1/sync/changes', {
      method: 'POST',
      headers: mailHeaders,
      body: JSON.stringify([
        {
          table: 'sr_user_bookmark',
          id: savedUuid,
          op: 'PUT',
          data: { metadata: JSON.stringify({ bookmark: { target_url: 'slax-newsletter://message/' + entryId.split(':')[1], title: 'Must not overwrite' } }) }
        }
      ])
    })
    assert.equal(internalPut.body.code, 400)
    assert.equal(resources.sql(pg.id, 'http_reader', `SELECT status||'|'||content_key FROM sr_bookmark WHERE id=${savedId}`), beforeInternalPut)

    const savedBody = await localFetch(`http://localhost:${httpPort}/v1/bookmark/content`, {
      method: 'POST',
      headers: { ...mailHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ bookmark_uid: savedUuid })
    })
    assert.equal(savedBody.status, 200)
    assert.ok((await savedBody.text()).includes('Runtime newsletter body'))
    const contentConfig = resolve(resources.workspace, 'newsletter-content-client.json')
    writeFileSync(
      contentConfig,
      JSON.stringify({
        name: 'newsletter-content-client',
        compatibility_date: '2025-05-05',
        services: [{ binding: 'BACKEND', service: `root-tooling-${httpPort}-edge`, entrypoint: 'ContentEntry' }]
      })
    )
    const { getPlatformProxy } = createRequire(import.meta.url)('wrangler')
    const previousRegistry = process.env.WRANGLER_REGISTRY_PATH
    process.env.WRANGLER_REGISTRY_PATH = resolve(resources.workspace, 'worker-home/config/.wrangler/registry')
    let contentProxy: any
    try {
      contentProxy = await getPlatformProxy({ configPath: contentConfig, envFiles: [resources.emptyEnv], remoteBindings: false })
    } finally {
      if (previousRegistry === undefined) delete process.env.WRANGLER_REGISTRY_PATH
      else process.env.WRANGLER_REGISTRY_PATH = previousRegistry
    }
    try {
      assert.equal(resources.sql(pg.id, 'http_reader', 'SELECT snapshot_sharing FROM sr_user WHERE id=1'), 't')
      for (const headers of [{}, secondHeaders]) {
        const response = await contentProxy.env.BACKEND.fetch(`https://content.internal/content/meta?uuid=${savedUuid}`, { headers })
        assert.equal(response.status, 200)
      }
      resources.sql(pg.id, 'http_reader', 'UPDATE sr_user SET snapshot_sharing=false WHERE id=1')
      for (const headers of [{}, secondHeaders]) {
        const response = await contentProxy.env.BACKEND.fetch(`https://content.internal/content/meta?uuid=${savedUuid}`, { headers })
        assert.equal(response.status, 404)
      }
      const response = await contentProxy.env.BACKEND.fetch(`https://content.internal/content/meta?uuid=${savedUuid}`, { headers: mailHeaders })
      assert.equal(response.status, 200)
      resources.sql(
        pg.id,
        'http_reader',
        `UPDATE sr_user SET snapshot_sharing=true WHERE id=1; INSERT INTO sr_bookmark_share(bookmark_id,user_id,share_code,is_enable) VALUES(${savedId},1,'',false)`
      )
      for (const headers of [{}, secondHeaders]) {
        const response = await contentProxy.env.BACKEND.fetch(`https://content.internal/content/meta?uuid=${savedUuid}`, { headers })
        assert.equal(response.status, 404)
      }
    } finally {
      await contentProxy.dispose()
    }
    resources.sql(pg.id, 'http_reader', `UPDATE sr_user_bookmark SET deleted_at=now(),is_starred=true,alias_title='Kept title' WHERE uuid='${savedUuid}'`)
    const restored = await request('newsletter-save-restore', savePath, saveInit)
    assert.equal(restored.body.data.result, 'restored')
    assert.equal(restored.body.data.bookmark_user_uuid, savedUuid)
    assert.equal(resources.sql(pg.id, 'http_reader', `SELECT is_starred AND alias_title='Kept title' AND deleted_at IS NULL FROM sr_user_bookmark WHERE uuid='${savedUuid}'`), 't')
    assert.equal(resources.sql(pg.id, 'http_reader', `SELECT is_enable FROM sr_bookmark_share WHERE bookmark_id=${savedId} AND user_id=1`), 'f')
    evidence.newsletterCopy = 'independent HTML/text; follows global sharing on/off; owner read; explicit off preserved across restore; repeat identity; real Jieba/D1 fulltext'
    evidence.twoUserDelivery = 'one literal route format, distinct registered details and private bodies; cross-user body denied'
    // Exercise account revocation using only existing user state in this disposable fixture.
    resources.sql(pg.id, 'http_reader', 'UPDATE sr_user SET deleted_at=now() WHERE id=1')
    try {
      const rejected = await localFetch(`http://localhost:${httpPort}/cdn-cgi/local/email?from=bounce%40example.com&to=${encodeURIComponent(address.body.data.address)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'message/rfc822' },
        body: rawMail.replace('<newsletter-runtime-smoke@example.com>', '<deleted-owner-smoke@example.com>')
      })
      assert.equal(rejected.status, 400, await rejected.text())
      assert.equal(resources.sql(pg.id, 'http_reader', 'SELECT count(*) FROM sr_newsletter_feed WHERE user_id=1'), '1')
      assert.equal(resources.sql(pg.id, 'http_reader', "SELECT count(*) FROM sr_platform_bind WHERE user_id=1 AND platform='newsletter'"), '1')
      assert.equal((await request('deleted-owner-feed', '/v1/feed/entries', { headers: mailHeaders })).status, 401)
      evidence.newsletterRevocation = 'sr_user.deleted_at alone denies email and authenticated Feed access; retained binding; no new mail row'
    } finally {
      resources.sql(pg.id, 'http_reader', 'UPDATE sr_user SET deleted_at=NULL WHERE id=1')
    }
    const disabled = await request('newsletter-disable', '/v1/user/setting/disable', {
      method: 'POST',
      headers: { ...mailHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ key: 'lab:newsletter' })
    })
    assert.equal(disabled.body.code, 200)
    assert.equal(
      (
        await request('newsletter-hidden', '/v1/feed/entries', {
          headers: mailHeaders
        })
      ).body.data.items.length,
      0
    )
    assert.equal(
      (
        await request('newsletter-denied', `/v1/feed/entries/${entryId}`, {
          headers: mailHeaders
        })
      ).body.code,
      404
    )
    const afterDisable = await localFetch(`http://localhost:${httpPort}/v1/bookmark/content`, {
      method: 'POST',
      headers: { ...mailHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ bookmark_uid: savedUuid })
    })
    assert.equal(afterDisable.status, 200)
    const copiedBody = await afterDisable.text()
    assert.ok(copiedBody.includes('Runtime newsletter body'))
    assert.ok(copiedBody.includes('data:image/png;base64,' + inlineImage))
    assert.ok(copiedBody.includes('large.pdf') && copiedBody.length < 10000, 'The independent Inbox body keeps metadata, not the discarded PDF')
    evidence.newsletterLargeAttachment = '8 MiB PDF drained by actual Edge handler; CLI repeated delivery deduplicates; Feed and independent Inbox contain name only'
    evidence.newsletterCid = 'actual local email MIME Content-ID -> embedded PNG in authenticated Feed and independent Inbox copy'
    const timingSamples = workerLog
      .split('newsletter.receive')
      .slice(1)
      .flatMap(part => {
        const match = /total_ms["']?\s*:\s*(\d+)/.exec(part.slice(0, 1500))
        return match ? [Number(match[1])] : []
      })
    evidence.newsletterTiming = { completeHandlerWithCleanup: true, localSamplesMs: timingSamples }
    // Leave the historical bookmark smoke's empty-list precondition intact.
    resources.sql(
      pg.id,
      'http_reader',
      `DELETE FROM sr_user_bookmark WHERE bookmark_id=${savedId};DELETE FROM sr_bookmark_share WHERE bookmark_id=${savedId};DELETE FROM sr_bookmark WHERE id=${savedId}`
    )
    const rejection = await localFetch(`http://localhost:${httpPort}/cdn-cgi/local/email?from=bounce%40example.com&to=feed%2Bunknown%40${newsletterDomain}`, {
      method: 'POST',
      headers: { 'Content-Type': 'message/rfc822' },
      body: rawMail
    })
    evidence.newsletterRejection = {
      status: rejection.status,
      body: await rejection.text()
    }
    assert.equal(resources.sql(pg.id, 'http_reader', 'SELECT count(*) FROM sr_newsletter_feed'), '2')
    evidence.newsletterDomain = newsletterDomain
    evidence.newsletterRuntime = 'actual local Edge email twice -> one mail row; R2 body through Core; disabled reads denied; unknown recipient creates no mail row'

    const listPath = '/v1/bookmark/list?page=1&size=20'
    for (const [label, headers] of [
      ['unauthorized', {}],
      ['invalid-token', { Authorization: 'Bearer invalid' }],
      [
        'spoofed-edge-identity',
        {
          'x-slax-edge-secret': vars.EDGE_SHARED_SECRET,
          'x-slax-edge-identity': btoa(
            JSON.stringify({
              deId: 1,
              enId: 1,
              email: 'saver@smoke.invalid',
              lang: 'en',
              audience: 'reader'
            })
          )
        }
      ]
    ] as [string, Record<string, string>][]) {
      const response = await request(label, listPath, { headers })
      assert.equal(response.status, 401)
      assert.equal(response.body.code, 401)
    }
    const headers = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
    if (forks) {
      const result = await forks.exercise(
        (path, init) => localFetch(`http://localhost:${httpPort}${path}`, init),
        headers,
        vars.FRONT_END_URL,
        id => new Hashid(vars as Env, 1).encodeId(id)
      )
      const acceptedReceipts = () => new Set(workerLog.match(/fixture-fork-receipt-accepted fork-receipt-1-\d+-\d+/g)).size
      await poll(() => acceptedReceipts() >= result.scheduledReceipts, 'mail provider accepted the scheduled Fork receipts')
      assert.equal(acceptedReceipts(), result.scheduledReceipts)
      evidence.fork = { ...result, acceptedReceipts: acceptedReceipts() }
    }
    const before = await request('list-before', listPath, { headers })
    assert.equal(before.status, 200)
    assert.equal(before.body.code, 200)
    assert.deepEqual(before.body.data, [])
    const invalidYoutubeTarget = 'https://www.youtube.com/watch?v=short&token=smoke-private'
    const rejectedYoutube = await request('youtube-invalid-add', '/v1/bookmark/add', {
      method: 'POST',
      headers,
      body: JSON.stringify({ target_url: invalidYoutubeTarget, target_title: 'Invalid video', content: '<p>not saved</p>' })
    })
    assert.equal(rejectedYoutube.status, 400)
    assert.equal(rejectedYoutube.body.code, 400)
    assert.equal(resources.sql(pg.id, 'http_reader', "SELECT count(*) FROM sr_bookmark WHERE private_user=1 AND target_url LIKE 'https://www.youtube.com/watch%'"), '0')
    assert.equal(resources.sql(pg.id, 'http_reader', "SELECT count(*) FROM sr_user_bookmark WHERE user_id=1 AND bookmark_id IN (SELECT id FROM sr_bookmark WHERE target_url LIKE 'https://www.youtube.com/watch%')"), '0')
    const rejectedYoutubeUrl = await request('youtube-invalid-add-url', '/v1/bookmark/add_url', {
      method: 'POST',
      headers,
      body: JSON.stringify({ target_url: invalidYoutubeTarget, target_title: 'Invalid video URL' })
    })
    assert.equal(rejectedYoutubeUrl.status, 400)
    assert.equal(rejectedYoutubeUrl.body.code, 400)
    assert.equal(resources.sql(pg.id, 'http_reader', "SELECT count(*) FROM sr_bookmark WHERE private_user=1 AND target_url LIKE 'https://www.youtube.com/watch%'"), '0')
    assert.equal(resources.sql(pg.id, 'http_reader', "SELECT count(*) FROM sr_user_bookmark WHERE user_id=1 AND bookmark_id IN (SELECT id FROM sr_bookmark WHERE target_url LIKE 'https://www.youtube.com/watch%')"), '0')
    await poll(() => workerLog.includes('[bookmark/add] save rejected: route=/v1/bookmark/add method=POST'), 'safe YouTube rejection log')
    await poll(() => workerLog.includes('[bookmark/add] save rejected: route=/v1/bookmark/add_url method=POST'), 'safe YouTube add_url rejection log')
    assert.ok(!workerLog.includes('smoke-private'))
    evidence.youtubeValidation = {
      status: rejectedYoutube.status,
      code: rejectedYoutube.body.code,
      addUrlStatus: rejectedYoutubeUrl.status,
      addUrlCode: rejectedYoutubeUrl.body.code,
      bookmarkWrites: 0,
      relationWrites: 0,
      safeLog: true
    }
    const targetUrl = `${vars.FRONT_END_URL}/s/SmokeA1`
    const added = await request('bookmark-add', '/v1/bookmark/add', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        target_url: targetUrl,
        target_title: 'Smoke',
        content: '',
        tags: []
      })
    })
    assert.equal(added.status, 200)
    assert.equal(added.body.code, 200)
    const encodedId = added.body.data.bmId
    assert.ok(Number.isSafeInteger(encodedId) && encodedId > 0)
    const id = new Hashid(vars as Env, 1).decodeId(encodedId)
    assert.ok(Number.isSafeInteger(id) && id > 1)
    const stored = JSON.parse(
      resources.sql(
        pg.id,
        'http_reader',
        `SELECT row_to_json(b) FROM (SELECT ub.user_id,ub.type,b.title,b.target_url FROM sr_user_bookmark ub JOIN sr_bookmark b ON b.id=ub.bookmark_id WHERE ub.user_id=1 AND ub.bookmark_id=${id}) b`
      )
    )
    assert.deepEqual(stored, {
      user_id: 1,
      type: 1,
      title: 'Isolated HTTP source',
      target_url: targetUrl
    })
    evidence.pgAfterAdd = stored
    assert.equal(d1('DB_FULLTEXT', `SELECT count(*) AS n FROM slax_user_bookmark WHERE user_id=1 AND bookmark_id=${id}`)[0].n, 1)
    assert.equal(d1('DB', `SELECT count(*) AS n FROM slax_user_bookmark_change WHERE user_id=1 AND bookmark_id=${id} AND action='add'`)[0].n, 1)
    const listed = await request('bookmark-list', listPath, { headers })
    assert.equal(listed.status, 200)
    assert.equal(listed.body.code, 200)
    assert.ok(JSON.stringify(listed.body.data).includes(targetUrl))
    await poll(
      () =>
        resources.sql(
          pg.id,
          'http_logs',
          `SELECT count(*) FROM user_logs WHERE user_id=1 AND event_name='bookmark_add' AND extra_data->>'bookmark_id'='${id}' AND extra_data->>'status'='success'`
        ) === '1',
      'bookmark_add log persisted'
    )
    evidence.logsBookmarkAdd = 'one persisted success event for the created bookmark'
    const deleted = await request('bookmark-delete', '/v1/bookmark/del', {
      method: 'POST',
      headers,
      body: JSON.stringify({ bookmark_id: encodedId })
    })
    assert.equal(deleted.status, 200)
    assert.equal(deleted.body.code, 200)
    await poll(() => resources.sql(pg.id, 'http_reader', `SELECT count(*) FROM sr_user_bookmark WHERE user_id=1 AND bookmark_id=${id}`) === '0', 'PG relation deleted')
    await poll(() => resources.sql(pg.id, 'http_reader', `SELECT count(*) FROM sr_bookmark WHERE id=${id}`) === '0', 'private PG bookmark deleted')
    evidence.pgAfterDelete = { relationCount: 0, bookmarkCount: 0 }
    assert.equal(d1('DB_FULLTEXT', `SELECT count(*) AS n FROM slax_user_bookmark WHERE user_id=1 AND bookmark_id=${id}`)[0].n, 0)
    const changes = d1('DB', `SELECT action FROM slax_user_bookmark_change WHERE user_id=1 AND bookmark_id=${id} ORDER BY id`)
    assert.deepEqual(changes, [{ action: 'add' }, { action: 'delete' }])
    evidence.d1Changes = changes
    evidence.d1Fulltext = { afterAdd: 1, afterDelete: 0 }
    assert.equal(resources.sql(pg.id, 'http_reader', "SELECT count(*) FROM sr_bookmark_share WHERE user_id=2 AND bookmark_id=1 AND share_code='SmokeA1'"), '1')
    assert.equal(resources.sql(pg.id, 'http_reader', 'SELECT count(*) FROM sr_user_bookmark WHERE user_id=2 AND bookmark_id=1'), '1')
    const after = await request('list-after-delete', listPath, { headers })
    assert.equal(after.status, 200)
    assert.equal(after.body.code, 200)
    assert.deepEqual(after.body.data, [])
    evidence.sourceShareRetained = true
    resources.sql(
      pg.id,
      'http_reader',
      `
      INSERT INTO sr_user_passkey(user_id,rp_id,credential_id,public_key) VALUES
      (1,'reader.smoke.invalid','deletion-fixture-user1',decode('010203','hex')),
      (2,'reader.smoke.invalid','deletion-fixture-user2',decode('040506','hex'));
    `
    )
    const { exerciseDiagnosticFeedback } = await import('./diagnosticSmoke')
    evidence.diagnostics = await exerciseDiagnosticFeedback(
      (path, options) => localFetch(`http://localhost:${httpPort}${path}`, options),
      headers,
      query => resources.sql(pg.id, 'http_reader', query),
      vars.DIAGNOSTIC_DOWNLOAD_SECRET,
      () => workerLog,
      async key => (await (await localFetch(`http://localhost:${httpPort}/__fixture/diagnostic-object-missing?key=${encodeURIComponent(key)}`, { headers })).json()) as boolean
    )
    assert.equal(resources.sql(pg.id, 'http_reader', "SELECT count(*) FROM sr_platform_bind WHERE user_id=1 AND platform<>'newsletter'"), '0')
    assert.equal(resources.sql(pg.id, 'http_reader', "SELECT count(*) FROM sr_platform_bind WHERE user_id=1 AND platform='newsletter'"), '1')
    assert.equal(resources.sql(pg.id, 'http_reader', 'SELECT count(*) FROM sr_newsletter_feed WHERE user_id=1'), '0')
    assert.equal(resources.sql(pg.id, 'http_reader', 'SELECT count(*) FROM sr_user_passkey WHERE user_id=1'), '0')
    assert.equal(resources.sql(pg.id, 'http_reader', "SELECT count(*) FROM sr_user_passkey WHERE user_id=2 AND credential_id='deletion-fixture-user2'"), '1')
    evidence.deletedAccountBindings = 'cleanup removed mail content, passkeys and ordinary bindings; retained Newsletter reservation and other-owner passkey'
    const admissions = (await (await localFetch(`http://localhost:${httpPort}/__fixture/vector-maintenance-admissions`, { headers })).json()) as {
      target: { kind: string; id: number; userId?: number; preference?: string }
    }[]
    assert.ok(admissions.some(({ target }) => target.kind === 'article' && target.userId === 1 && target.id === id))
    assert.ok(admissions.some(({ target }) => target.kind === 'user' && target.id === 1 && target.preference === 'article'))
    evidence.vectorMaintenance = { boundary: 'admission-only fixture; no model or Vectorize execution', count: admissions.length, ownerSpecificDeletion: true }
    evidence.status = 'passed'
  } catch (error) {
    evidence.status = 'failed'
    evidence.error = String(error)
    const beforeCleanup = workerLog.slice(-20000)
    console.error('HTTP_PRE_TERMINATION_EVIDENCE_BEGIN')
    console.error(beforeCleanup)
    console.error('HTTP_PRE_TERMINATION_EVIDENCE_END')
    console.error(error)
    process.exitCode = 1
  } finally {
    if (worker?.pid) {
      try {
        process.kill(-worker.pid, 'SIGTERM')
      } catch {
        /* already exited */
      }
      await delay(1000)
      try {
        process.kill(-worker.pid, 'SIGKILL')
      } catch {
        /* already exited */
      }
    }
    await forks?.dispose()
    await emailRedis?.dispose()
    resources.cleanup()
    writeFileSync(resolve(resources.workspace, 'worker.log'), workerLog)
    writeFileSync(resolve(resources.workspace, 'http-results.json'), JSON.stringify(evidence, null, 2))
    if (evidence.status === 'failed') console.error(workerLog.slice(-16000))
    console.log(`HTTP acceptance: ${evidence.status}`)
    console.log(JSON.stringify(evidence, null, 2))
    resources.removeWorkspace()
    rmSync(ipcTemp, { recursive: true, force: true })
  }
}
void main()
