import fs from 'node:fs'
import path from 'node:path'
import { parse, stringify, type TomlTable } from 'smol-toml'
import { API_ROOT, API_TSCONFIG, ROOT, LOCAL_DIR } from '../root'

export { API_ROOT, ROOT }
export const TARGETS = ['core', 'edge', 'ai', 'objects', 'vector', 'browser'] as const
export type Target = (typeof TARGETS)[number]
export const CONFIG_DIR = LOCAL_DIR
export const CONFIG_TEMPLATE = path.join(ROOT, 'deploy/cloudflare/api.toml.example')
export const CONFIG_PATH = path.resolve(ROOT, process.env.SLAX_API_CONFIG || path.join(CONFIG_DIR, 'api.toml'))
export const GENERATED_DIR = process.env.SLAX_API_GENERATED_DIR ? path.resolve(process.env.SLAX_API_GENERATED_DIR) : path.join(CONFIG_DIR, '.generated')
export const LOCAL_STATE = path.join(ROOT, 'deploy/local/.wrangler/state')
export type ApiConfig = TomlTable
const channels: Record<string, string> = {
  TWITTER_PARSER: 'slax-reader-parser-twitter',
  FETCH_RETRY_PARSER: 'slax-reader-parser-fetch-retry-prod',
  STRIPE_QUEUE: 'slax-reader-parser-stripe',
  IMPORT_OTHER: 'slax-reader-import-other',
  IMPORT_OTHER_SLOW: 'slax-reader-import-other-slow',
  IMPORT_OTHER_DQL: 'slax-reader-import-other-dql',
  USER_DELETION_QUEUE: 'slax-reader-user-deletion'
}
const rows = (value: unknown): TomlTable[] => (Array.isArray(value) ? (value as TomlTable[]) : [])

// Core, AI and Objects query the primary PostgreSQL database; Edge and Browser stay next to the user.
export const DATABASE_REGION = 'aws:ap-southeast-1'
const PLACED: readonly Target[] = ['core', 'ai', 'objects']
// Vector answers untagged bookmark search beside the query encoder and the V5 article index, which serve from North
// America. Placement applies only to fetch handlers, so AI reaches it with a fetch over VECTOR_SEARCH, not RPC.
export const VECTOR_REGION = 'aws:us-east-1'
// Stateless Durable Objects owned by the Objects Worker.
export const OBJECT_CLASSES: Record<string, string> = { SLAX_JIEBA: 'SlaxJieba', WEBSOCKET_SERVER: 'SlaxWebSocketServer', SCREENSHOT_BROWSER: 'ScreenshotBrowser' }
export const OBJECTS_MIGRATIONS = [{ tag: 'objects-v1', new_sqlite_classes: Object.values(OBJECT_CLASSES) }]
// The removed MCP server's namespaces are deleted with their stored sessions. Core appends this tag to the
// operator history whenever that history created the class, and in `retire-mcp`. Edge's legacy history is not in
// configuration, so Edge carries only this tag and only in `retire-mcp`.
export const MCP_RETIREMENT = { tag: 'retire-mcp-v1', deleted_classes: ['SlaxMcpServer'] }
// Per-Worker MCP handling chosen by the release from the account state (deploy.ts releaseOrder): `keep-mcp`
// publishes Core still exporting the stub class while the old Edge binds its namespace; `retire-mcp` deletes the
// Worker's namespace, or keeps Core's deletion tag once Core's live migration tag is it.
export type McpPhase = 'retired' | 'keep-mcp' | 'retire-mcp'
const createsMcp = (history: unknown) => rows(history).some(row => Array.isArray(row.new_sqlite_classes) && row.new_sqlite_classes.includes('SlaxMcpServer'))
const deletesMcp = (history: unknown) => rows(history).some(row => Array.isArray(row.deleted_classes) && row.deleted_classes.includes('SlaxMcpServer'))
// Bindings each Worker reads at runtime; every other binding is removed from its generated configuration.
const OWNED: Record<Exclude<Target, 'browser' | 'vector'>, readonly string[]> = {
  edge: ['r2_buckets', 'ratelimits', 'pipelines', 'services', 'queues', 'triggers'],
  core: [
    'ai',
    'browser',
    'd1_databases',
    'hyperdrive',
    'kv_namespaces',
    'r2_buckets',
    'ratelimits',
    'pipelines',
    'services',
    'queues',
    'triggers',
    'workflows',
    'durable_objects',
    'migrations',
    'rules'
  ],
  ai: ['d1_databases', 'hyperdrive', 'kv_namespaces', 'r2_buckets', 'ratelimits', 'pipelines', 'services', 'queues', 'workflows', 'durable_objects', 'vectorize', 'rules'],
  objects: ['browser', 'd1_databases', 'hyperdrive', 'r2_buckets', 'durable_objects', 'migrations', 'rules']
}
const BINDING_KEYS = [
  'ai',
  'browser',
  'd1_databases',
  'hyperdrive',
  'kv_namespaces',
  'r2_buckets',
  'ratelimits',
  'pipelines',
  'services',
  'queues',
  'triggers',
  'workflows',
  'durable_objects',
  'migrations',
  'vectorize',
  'rules'
]

// Wrangler bindings and vars are not inherited by named environments.
const environmentBindings = [
  'agent_memory',
  'ai',
  'ai_search',
  'ai_search_namespaces',
  'analytics_engine_datasets',
  'artifacts',
  'browser',
  'cloudchamber',
  'connect',
  'containers',
  'd1_databases',
  'define',
  'dispatch_namespaces',
  'durable_objects',
  'flagship',
  'hyperdrive',
  'images',
  'kv_namespaces',
  'media',
  'mtls_certificates',
  'pipelines',
  'queues',
  'r2_buckets',
  'ratelimits',
  'secrets',
  'secrets_store_secrets',
  'send_email',
  'services',
  'stream',
  'streaming_tail_consumers',
  'tail_consumers',
  'unsafe',
  'unsafe_hello_world',
  'vars',
  'vectorize',
  'version_metadata',
  'vpc_networks',
  'vpc_services',
  'websearch',
  'worker_loaders',
  'workflows'
]

export function selectEnvironment(source: TomlTable, environment?: string, local = false): ApiConfig {
  const config = structuredClone(source)
  const environments = config.env as TomlTable | undefined
  const selected = environment || (local && environments?.dev ? 'dev' : undefined)
  if (selected) {
    const override = environments?.[selected]
    if (!override || typeof override !== 'object' || Array.isArray(override)) throw new Error(`Missing [env.${selected}] in api.toml; no configuration files were changed`)
    // A Pipeline stream is only reachable through the top-level binding (`remote = true`), and the
    // [env.*] sections do not declare one. A locally started Worker still has to submit events, so
    // the local run keeps it; deployments keep Wrangler's "not inherited" semantics.
    const pipelines = local ? config.pipelines : undefined
    for (const key of environmentBindings) delete config[key]
    Object.assign(config, override)
    if (pipelines !== undefined && config.pipelines === undefined) config.pipelines = structuredClone(pipelines)
    config.name = (override as TomlTable).name ?? `${source.name}-${selected}`
  }
  delete config.env
  delete config.dev
  return config
}

export function readConfig(filename = CONFIG_PATH, environment = process.env.SLAX_API_ENV, local = false): ApiConfig {
  const resolved = path.resolve(ROOT, filename)
  if (!fs.existsSync(resolved)) throw new Error('API configuration is missing. Prepare api.toml using deploy/cloudflare/api.toml.example.')
  const config = selectEnvironment(parse(fs.readFileSync(resolved, 'utf8')), environment, local)
  return validateConfig(config, resolved)
}

export function workerNames(config: ApiConfig): Record<Target, string> {
  const services = rows(config.services)
  const service = (binding: string) => services.find(row => row.binding === binding)?.service
  const core = String(config.name ?? '')
  // Preserve the deployment identities used by the original backend. An optional
  // native EDGE service binding selects a different public Worker explicitly.
  const legacyEdge: Record<string, string> = { 'reader-core': 'slax-read-backend', 'reader-core-dev': 'reader-backend-dev', 'reader-core-beta': 'slax-read-backend-beta' }
  return {
    core,
    edge: String(service('EDGE') ?? legacyEdge[core] ?? `${core}-edge`),
    ai: String(service('AIGC') ?? service('VECTOR') ?? ''),
    objects: String(service('OBJECTS') ?? (core.startsWith('reader-core') ? core.replace(/^reader-core/, 'reader-objects') : `${core}-objects`)),
    vector: String(service('VECTOR_SEARCH') ?? (core.startsWith('reader-core') ? core.replace(/^reader-core/, 'reader-vector') : `${core}-vector`)),
    browser: String(service('SlaxBrowser') ?? '')
  }
}

const isHttpsOrigin = (value: string) => {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.origin === value && !url.username && !url.password
  } catch {
    return false
  }
}

export function validateConfig(config: ApiConfig, filename: string): ApiConfig {
  if (config.workers) throw new Error(`${filename}: use native Wrangler name/services/[env.*] configuration; [workers.*] is not supported`)
  if (config.placement !== undefined)
    throw new Error(
      `${filename}: remove placement; apps/api/script/deploy/config.ts places Core, AI and Objects in ${DATABASE_REGION}, Vector in ${VECTOR_REGION}, and Edge/Browser near the user`
    )
  const names = workerNames(config)
  const fields = {
    core: 'name',
    edge: 'services.EDGE.service',
    ai: 'services.AIGC.service (or VECTOR)',
    objects: 'services.OBJECTS.service',
    vector: 'services.VECTOR_SEARCH.service',
    browser: 'services.SlaxBrowser.service'
  }
  const owners = new Map<string, string>()
  for (const target of TARGETS) {
    const name = names[target]
    if (!/^[a-z0-9_][a-z0-9_-]*$/.test(name)) throw new Error(`${filename}: ${fields[target]} is missing or invalid; use lowercase letters, digits, underscores or hyphens`)
    if (owners.has(name)) throw new Error(`${filename}: ${fields[target]} and ${fields[owners.get(name) as Target]} must be distinct`)
    owners.set(name, target)
  }
  if (!config.compatibility_date || !Array.isArray(config.compatibility_flags) || !config.compatibility_flags.includes('global_fetch_strictly_public'))
    throw new Error('Set compatibility_date and retain global_fetch_strictly_public in compatibility_flags')
  const vars = config.vars as TomlTable | undefined
  if (!vars?.BACKEND_API_PREFIX) throw new Error('vars.BACKEND_API_PREFIX is required for HTTP host routing')
  const origin = new URL(String(vars.BACKEND_API_PREFIX))
  if (!['http:', 'https:'].includes(origin.protocol) || origin.username || origin.password || origin.search || origin.hash || origin.pathname !== '/')
    throw new Error('BACKEND_API_PREFIX must be an HTTP(S) origin without credentials or a path')
  for (const key of Object.keys(vars ?? {})) if (/^(STRIPE_CONNECT|NOTE_STRIPE|SES_)/.test(key)) throw new Error(`${key} is retired and must be removed from Reader configuration`)
  if (vars?.POWERSYNC_API_URLS !== undefined) {
    const origins = typeof vars.POWERSYNC_API_URLS === 'string' ? vars.POWERSYNC_API_URLS.split(',').map(origin => origin.trim()) : []
    if (!origins.length || origins.some(origin => !isHttpsOrigin(origin)) || new Set(origins).size !== origins.length)
      throw new Error(`${filename}: POWERSYNC_API_URLS must list distinct HTTPS origins without credentials, a path, a query or a fragment`)
  }
  for (const workflow of rows(config.workflows)) {
    const retention = workflow.default_retention
    if (retention === undefined) continue
    const keys = retention && typeof retention === 'object' && !Array.isArray(retention) ? Object.keys(retention) : []
    if (!keys.length || keys.some(key => !['success_retention', 'error_retention'].includes(key) || !validRetention((retention as TomlTable)[key])))
      throw new Error(
        `${filename}: workflow ${String(workflow.name)} default_retention needs success_retention and/or error_retention as milliseconds or a duration such as "1 day"`
      )
  }
  for (const workflow of rows(config.workflows)) {
    const concurrency = workflow.concurrency
    if (concurrency === undefined) continue
    const keys = concurrency && typeof concurrency === 'object' && !Array.isArray(concurrency) ? Object.keys(concurrency) : []
    const limit = (concurrency as TomlTable).limit
    if (keys.length !== 1 || keys[0] !== 'limit' || !Number.isInteger(limit) || (limit as number) < 1)
      throw new Error(`${filename}: workflow ${String(workflow.name)} concurrency needs only limit as a positive integer`)
  }
  queueMapping(config)
  // Build every target before any remote operation to validate merged values.
  for (const target of TARGETS) workerConfig(config, target)
  return config
}

// Wrangler's Workflow duration: a positive whole number of milliseconds, or a number followed by a unit.
const validRetention = (value: unknown) =>
  (typeof value === 'number' && Number.isInteger(value) && value > 0) || (typeof value === 'string' && /^\d+(?:\.\d+)? +(?:second|minute|hour|day|week|month|year)s?$/.test(value))

export function queueMapping(config: ApiConfig): Record<string, string> {
  const queues = config.queues as TomlTable | undefined
  const producers = rows(queues?.producers)
  const result: Record<string, string> = Object.create(null)
  for (const consumer of rows(queues?.consumers)) {
    const producer = producers.find(producer => producer.queue === consumer.queue)
    // Preserve the original config; this obsolete queue has no dispatch mapping.
    if (producer?.binding === 'PRODUCER' && consumer.queue === 'slax-reader-parser-dev') continue
    const logical =
      producer?.binding ??
      (consumer.queue === channels.IMPORT_OTHER_DQL ||
      rows(queues?.consumers).some(row => row.dead_letter_queue === consumer.queue && producers.some(p => p.queue === row.queue && p.binding === 'IMPORT_OTHER'))
        ? 'IMPORT_OTHER_DQL'
        : undefined)
    if (typeof consumer.queue !== 'string' || !Object.prototype.hasOwnProperty.call(channels, String(logical)))
      throw new Error('Every queue consumer needs a supported logical channel or matching producer binding')
    if (result[consumer.queue]) throw new Error('Duplicate queue consumer name')
    result[consumer.queue] = channels[String(logical)]
  }
  return result
}

export function workerConfig(config: ApiConfig, target: Target, local = false, mcp: McpPhase = 'retired'): TomlTable {
  const output = structuredClone(config)
  const names = workerNames(config)
  output.name = names[target]
  if (target === 'browser') return browserConfig(output)
  if (target === 'vector') return vectorConfig(output, local)
  const internal = { CORE: names.core, EDGE: names.edge, AIGC: names.ai, VECTOR: names.ai, OBJECTS: names.objects, VECTOR_SEARCH: names.vector, SlaxBrowser: names.browser }
  const services = target === 'edge' ? [] : rows(output.services).filter(service => !Object.prototype.hasOwnProperty.call(internal, String(service.binding)))
  // Edge forwards HTTP, and the queue, cron and email events it receives, to Core and AI.
  if (target === 'edge') services.push({ binding: 'CORE', service: names.core }, { binding: 'AIGC', service: names.ai })
  // Core reaches the Vectorize indexes through AI's RPC; AI binds them natively, so it needs no binding to itself.
  if (target === 'core') services.push({ binding: 'VECTOR', service: names.ai, entrypoint: 'AiEntry' }, { binding: 'SlaxBrowser', service: names.browser })
  // The default entrypoint, so AI's fetch to Vector runs in Vector's placement region.
  if (target === 'ai') services.push({ binding: 'VECTOR_SEARCH', service: names.vector })
  output.services = target === 'objects' ? [] : services
  // Edge stays every queue's consumer and forwards batches to Core, which maps queue names to handlers.
  const queue = output.queues as TomlTable | undefined
  if (target === 'core') {
    ;(output.vars as TomlTable).API_QUEUE_CHANNELS = JSON.stringify(queueMapping(output as ApiConfig))
    if (queue?.producers) output.queues = { producers: queue.producers }
    else delete output.queues
  } else if (target === 'edge' && queue?.consumers) output.queues = { consumers: queue.consumers }
  else if (queue?.producers && target === 'ai') output.queues = { producers: queue.producers }
  else delete output.queues
  const bindings = rows((output.durable_objects as TomlTable | undefined)?.bindings).filter(binding => binding.name !== 'MCP_OBJECT')
  output.durable_objects = {
    bindings: bindings.flatMap(binding => {
      const name = String(binding.name)
      if (name === 'SLAX_BROWSER') return target === 'core' ? [{ ...binding, script_name: names.browser }] : []
      if (Object.prototype.hasOwnProperty.call(OBJECT_CLASSES, name)) {
        if (target === 'edge') return []
        const own = { ...binding }
        if (target === 'objects') delete own.script_name
        else own.script_name = names.objects
        return [own]
      }
      if (name === 'VECTOR_V5_PREFERENCE') {
        if (target === 'core') {
          const own = { ...binding }
          delete own.script_name
          return [own]
        }
        return target === 'ai' ? [{ ...binding, script_name: names.core }] : []
      }
      return target === 'core' ? [binding] : []
    })
  }
  if (target === 'core' || target === 'ai')
    output.workflows = rows(output.workflows).map(workflow => {
      const result = { ...workflow }
      if (target === 'core') delete result.script_name
      else {
        // Wrangler rejects default_retention and concurrency on a binding to another Worker's Workflow; Core publishes them.
        result.script_name = names.core
        delete result.default_retention
        delete result.concurrency
      }
      return result
    })
  if (target === 'objects') output.migrations = structuredClone(OBJECTS_MIGRATIONS)
  if (target === 'core' && mcp !== 'keep-mcp' && (mcp === 'retire-mcp' || createsMcp(output.migrations)) && !deletesMcp(output.migrations))
    output.migrations = [...rows(output.migrations), structuredClone(MCP_RETIREMENT)]
  if (target !== 'ai') delete output.vectorize
  else if (local) output.vectorize = rows(output.vectorize).map(binding => ({ ...binding, remote: true }))
  for (const key of BINDING_KEYS) if (!OWNED[target].includes(key)) delete output[key]
  if (target === 'edge' && mcp === 'retire-mcp') output.migrations = [structuredClone(MCP_RETIREMENT)]
  // Edge owns the cron triggers and forwards each tick to Core; an empty list clears any left on another Worker.
  if (target !== 'edge') output.triggers = { crons: [] }
  if (target !== 'core' && output.r2_buckets) output.r2_buckets = rows(output.r2_buckets).filter(binding => binding.binding === 'OSS')
  if (target === 'objects') {
    output.d1_databases = rows(output.d1_databases).filter(binding => binding.binding === 'DB')
    output.hyperdrive = rows(output.hyperdrive).filter(binding => binding.binding === 'HYPERDRIVE')
  }
  if (target !== 'core' && output.vars) delete (output.vars as TomlTable).DIAGNOSTIC_DOWNLOAD_SECRET
  // Edge receives diagnostic download URLs and Core serves them; neither may record request URLs.
  if (['core', 'edge'].includes(target) && rows(config.r2_buckets).some(binding => binding.binding === 'DIAGNOSTICS')) {
    const observability = (output.observability || {}) as TomlTable
    output.observability = {
      ...observability,
      logs: { ...((observability.logs || {}) as TomlTable), invocation_logs: false },
      traces: { ...((observability.traces || {}) as TomlTable), enabled: false }
    }
  }
  if (target !== 'edge') {
    output.workers_dev = false
    delete output.route
    output.routes = []
    output.preview_urls = false
  }
  delete output.placement
  if (local) {
    delete output.route
    delete output.routes
  } else if (PLACED.includes(target)) output.placement = { region: DATABASE_REGION }
  return output
}

// Vector holds only the V5 article index and its runtime strings; it has no route, public hostname or other binding.
function vectorConfig(output: TomlTable, local: boolean): TomlTable {
  const article = rows(output.vectorize).filter(binding => binding.binding === 'VECTOR_V5_ARTICLE')
  for (const key of [...BINDING_KEYS, 'limits', 'placement']) delete output[key]
  output.vectorize = local ? article.map(binding => ({ ...binding, remote: true })) : article
  if (output.vars) delete (output.vars as TomlTable).DIAGNOSTIC_DOWNLOAD_SECRET
  output.triggers = { crons: [] }
  output.workers_dev = false
  delete output.route
  output.routes = []
  output.preview_urls = false
  if (local) delete output.routes
  else output.placement = { region: VECTOR_REGION }
  return output
}

function browserConfig(output: TomlTable): TomlTable {
  // The Browser Rendering binding is the Browser Worker's only resource; keep it before clearing the rest.
  const browser = structuredClone(output.browser)
  for (const key of [...BINDING_KEYS, 'limits', 'placement']) delete output[key]
  output.durable_objects = { bindings: [{ name: 'SLAX_BROWSER', class_name: 'SlaxBrowser' }] }
  output.migrations = [{ tag: 'v1', new_classes: ['SlaxBrowser'] }]
  output.browser = browser
  delete output.pipelines
  if (output.vars) delete (output.vars as TomlTable).DIAGNOSTIC_DOWNLOAD_SECRET
  output.workers_dev = false
  delete output.route
  output.routes = []
  output.preview_urls = false
  return output
}

// During keep-mcp, Core publishes a wrapper that also exports the MCP stub.
export const entryFile = (target: Target, mcp: McpPhase = 'retired') =>
  path.join(API_ROOT, mcp === 'keep-mcp' && target === 'core' ? 'src/entry/transition/core.ts' : `src/entry/${target}/index.ts`)

export function writeGenerated(config: ApiConfig, target: Target, outputDir = GENERATED_DIR, local = false, bootstrap = false, mcp: McpPhase = 'retired'): string {
  const directory = path.resolve(outputDir)
  const output = workerConfig(config, target, local, mcp)
  if (bootstrap) {
    delete output.services
    delete output.workflows
  }
  output.main = path.relative(directory, entryFile(target, mcp))
  output.tsconfig = path.relative(directory, API_TSCONFIG)
  for (const db of rows(output.d1_databases))
    db.migrations_dir = path.relative(directory, path.join(API_ROOT, 'prisma/d1_migrations', db.binding === 'DB_FULLTEXT' ? 'fulltext' : ''))
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 })
  const filename = path.join(directory, `${target}${bootstrap ? '.bootstrap' : ''}.toml`)
  if (fs.existsSync(filename)) fs.chmodSync(filename, 0o600)
  fs.writeFileSync(filename, stringify(output), { mode: 0o600 })
  return filename
}

export function checkRemote(config: ApiConfig): void {
  const origin = new URL(String((config.vars as TomlTable).BACKEND_API_PREFIX))
  if (origin.protocol !== 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname) || origin.hostname.endsWith('.invalid'))
    throw new Error('Remote deployment requires your real HTTPS BACKEND_API_PREFIX')
  if (TARGETS.some(target => (workerConfig(config, target).vars as TomlTable).RUN_ENV !== 'prod'))
    throw new Error('Remote deployment requires RUN_ENV = prod to disable development endpoints and enforce production checks')
  for (const [list, field] of [
    ['d1_databases', 'database_id'],
    ['kv_namespaces', 'id'],
    ['hyperdrive', 'id']
  ] as const) {
    for (const target of TARGETS)
      for (const row of rows(workerConfig(config, target)[list]))
        if (!row[field] || /^0{8}/.test(String(row[field]))) throw new Error(`${list}: replace placeholder resource IDs before deploying`)
  }
}

export function checkDeployment(config: ApiConfig): void {
  checkRemote(config)
  for (const binding of ['VECTOR_V5_ARTICLE', 'VECTOR_V5_USER', 'VECTOR_V5_COLLECTION'])
    if (!rows(config.vectorize).some(row => row.binding === binding && row.index_name)) throw new Error(`Missing ${binding} Vectorize binding`)
  if (!rows(config.workflows).some(row => row.binding === 'VECTOR_V5_MAINTENANCE_WORKFLOW' && row.class_name === 'VectorMaintenanceWorkflow'))
    throw new Error('Missing VECTOR_V5_MAINTENANCE_WORKFLOW binding')
  if (!rows((config.durable_objects as TomlTable | undefined)?.bindings).some(row => row.name === 'VECTOR_V5_PREFERENCE' && row.class_name === 'VectorPreferenceObject'))
    throw new Error('Missing VECTOR_V5_PREFERENCE Durable Object binding')
  if (!rows(config.migrations).some(row => Array.isArray(row.new_sqlite_classes) && row.new_sqlite_classes.includes('VectorPreferenceObject')))
    throw new Error('Missing VectorPreferenceObject new_sqlite_classes migration')
}

export function parseArgs(args: string[], allow: string[] = []) {
  let config = CONFIG_PATH
  let environment = process.env.SLAX_API_ENV || undefined
  let target: Target | undefined
  const flags = new Set<string>()
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg === '--config' && args[i + 1]) config = path.resolve(ROOT, args[++i])
    else if ((arg === '--env' || arg === '-e') && args[i + 1]) environment = args[++i]
    else if (allow.includes(arg)) flags.add(arg)
    else if (TARGETS.includes(arg as Target) && !target) target = arg as Target
    else throw new Error(`Unknown argument: ${arg}. Use [${TARGETS.join('|')}] [--config <path>] [--env <name>] ${allow.join(' ')}`)
  }
  return { config, environment, target, flags }
}
