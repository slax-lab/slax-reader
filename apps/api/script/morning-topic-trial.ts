import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import type { Localized, MorningTopic, TopicBuild, TopicMatch } from '../src/utils/morningTopic'
import { ROOT } from './root'
import { refreshEndpoint } from './vector-refresh'

export interface TrialOptions {
  users: number[]
  /** Absolute directory outside the repository: reports hold titles that accounts saved. */
  out: string
  date: string
}

export type TrialSender = (action: 'build' | 'match', body: unknown) => Promise<unknown>

type AccountResult = { user_id: number; match: TopicMatch } | { user_id: number; error: string }

interface TrialDay {
  date: string
  build: TopicBuild
  accounts: AccountResult[]
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
// Above the build's model bound (5 batches of 50 seconds) and below fetch's own 300-second limit
const REQUEST_TIMEOUT_MS = 290_000

/** The path with links resolved, for a directory that may not exist yet. */
function realDirectory(directory: string): string {
  if (fs.existsSync(directory)) return fs.realpathSync(directory)
  return path.join(realDirectory(path.dirname(directory)), path.basename(directory))
}

export function parseTrialOptions(args: string[], now = new Date()): TrialOptions {
  const values = new Map<string, string>()
  for (let index = 0; index < args.length; index += 2) {
    const [key, value] = [args[index], args[index + 1]]
    if (!['--users', '--out', '--date'].includes(key) || values.has(key)) throw new Error('invalid_option')
    if (!value || value.startsWith('--')) throw new Error('missing_option_value')
    values.set(key, value)
  }
  const users = [...new Set((values.get('--users') ?? '').split(',').map(id => (/^\d+$/.test(id) ? Number(id) : 0)))]
  if (!users.every(id => Number.isSafeInteger(id) && id > 0)) throw new Error('invalid_users')

  const out = values.get('--out')
  if (!out || !path.isAbsolute(out)) throw new Error('out_must_be_absolute')
  const relative = path.relative(fs.realpathSync(ROOT), realDirectory(path.resolve(out)))
  if (relative !== '..' && !relative.startsWith(`..${path.sep}`)) throw new Error('out_inside_repository')

  const date = values.get('--date') ?? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai' }).format(now)
  const parsed = new Date(`${date}T00:00:00Z`)
  if (!DATE.test(date) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) throw new Error('invalid_date')
  return { users, out: path.resolve(out), date }
}

export function requestSender(origin: URL, secret: string): TrialSender {
  return async (action, body) => {
    // A transport error can quote the request, so only its kind is reported
    const response = await fetch(new URL(`/v1/recommendations/morning-topics/${action}`, origin), {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: { 'X-Vector-Refresh-Secret': secret, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    }).catch(() => {
      throw new Error('request_failed_network')
    })
    if (response.status !== 200) throw new Error(`request_failed_${response.status}`)
    const reply = (await response.json().catch(() => null)) as { code?: number; data?: unknown } | null
    if (reply?.code !== 200) throw new Error(`request_failed_code_${Number(reply?.code)}`)
    return reply.data
  }
}

function earlierDays(out: string, date: string): TrialDay[] {
  if (!fs.existsSync(out)) return []
  return fs
    .readdirSync(out)
    .filter(name => name.endsWith('.json') && DATE.test(name.slice(0, -5)) && name.slice(0, -5) < date)
    .map(name => JSON.parse(fs.readFileSync(path.join(out, name), 'utf8')) as TrialDay)
}

function deliveredTo(userId: number, days: TrialDay[]): string[] {
  return days.flatMap(day => {
    const account = day.accounts.find(item => item.user_id === userId)
    if (!account || !('match' in account)) return []
    return day.build.topics.find(topic => topic.id === account.match.topic_id)?.articles.map(article => article.url) ?? []
  })
}

const REASONS: Record<TopicMatch['reason'], string> = {
  saves: '与最近的收藏接近',
  average: '最近没有可用的收藏，按整体偏好选择',
  cold_start: '没有收藏记录，选择来源最多的主题',
  no_match: '没有合适的主题'
}

const line = (value: string) => value.replace(/\s+/g, ' ').trim()
const bilingual = (value: Localized) => `${line(value.zh)}\n\n> EN: ${line(value.en)}`

function topicReport(topic: MorningTopic, index: number): string {
  const articles = topic.articles.map(
    article => `- **${line(article.title)}**（${line(article.source)}）\n  <${article.url}>\n  ${line(article.description.zh)}\n  EN: ${line(article.description.en)}`
  )
  return [`### ${index + 1}. ${line(topic.title.zh)}`, `EN: ${line(topic.title.en)}`, bilingual(topic.summary), articles.join('\n'), '评价：好 / 一般 / 差'].join('\n\n')
}

function accountReport(account: AccountResult, topics: MorningTopic[]): string {
  const heading = `### 账号 ${account.user_id}`
  if ('error' in account) return `${heading}\n\n匹配失败：${account.error}`
  const name = (id: string) => line(topics.find(topic => topic.id === id)?.title.zh ?? id)
  const { topic_id, reason, related_save, scores } = account.match
  const rows = [`- 主题：${topic_id ? name(topic_id) : '无'}`, `- 原因：${REASONS[reason]}`]
  if (related_save) rows.push(`- 相关收藏：${line(related_save.title)} <${related_save.url}>`)
  if (scores.length)
    rows.push(
      `- 最高分：${scores
        .slice(0, 3)
        .map(item => `${name(item.topic_id)} ${item.score.toFixed(2)}`)
        .join('；')}`
    )
  return `${heading}\n\n${rows.join('\n')}`
}

function dayReport({ date, build, accounts }: TrialDay): string {
  const { candidates, without_vector, groups, declined, failed } = build.counts
  return `${[
    `# 早间主题试验 ${date}`,
    `候选文章 ${candidates} 篇（缺少向量 ${without_vector} 篇），分组 ${groups} 个，写成主题 ${build.topics.length} 个，不成主题 ${declined} 个，失败 ${failed} 个。`,
    '## 主题',
    ...build.topics.map(topicReport),
    '## 账号匹配',
    ...accounts.map(account => accountReport(account, build.topics))
  ].join('\n\n')}\n`
}

/** One day of the trial. A date that already has a result keeps it, because later days exclude what it delivered. */
export async function runTrial({ users, out, date }: TrialOptions, { send, log }: { send: TrialSender; log: (message: string) => void }): Promise<void> {
  const result = path.join(out, `${date}.json`)
  if (fs.existsSync(result)) {
    log(`${date} already has a result; nothing changed`)
    return
  }
  const days = earlierDays(out, date)
  const build = (await send('build', {})) as TopicBuild
  // A model outage must not use up the date
  if (build.counts.failed && build.counts.failed === build.counts.groups) throw new Error('all_topics_failed')
  const accounts: AccountResult[] = []
  for (const userId of users) {
    try {
      accounts.push({ user_id: userId, match: (await send('match', { user_id: userId, topics: build.topics, delivered: deliveredTo(userId, days) })) as TopicMatch })
    } catch (error) {
      accounts.push({ user_id: userId, error: error instanceof Error ? error.message : 'request_failed' })
    }
  }
  const day: TrialDay = { date, build, accounts }
  // Reports hold titles that accounts saved, so only the operator can read them
  fs.mkdirSync(out, { recursive: true, mode: 0o700 })
  // The JSON file marks the date as finished, so it is written last
  fs.writeFileSync(path.join(out, `${date}.md`), dayReport(day), { mode: 0o600 })
  fs.writeFileSync(result, JSON.stringify(day, null, 2), { mode: 0o600 })
  log(`${date}: ${build.topics.length} topics, ${build.counts.failed} failed topics, ${accounts.filter(account => 'error' in account).length} failed accounts`)
}

async function main(): Promise<void> {
  const options = parseTrialOptions(process.argv.slice(2))
  const secret = process.env.VECTOR_REFRESH_SECRET
  if (!secret || /\s/.test(secret)) throw new Error('invalid_vector_refresh_secret')
  await runTrial(options, { send: requestSender(refreshEndpoint(process.env.VECTOR_REFRESH_URL), secret), log: message => console.log(message) })
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main().catch(error => {
    console.error(JSON.stringify({ error: error instanceof Error && /^[a-z_\d]{1,100}$/.test(error.message) ? error.message : 'morning_topic_trial_failed' }))
    process.exitCode = 1
  })
}
