import { articleIdentity } from './discoveryRanking'
import { center, cosineSimilarity } from './recommendationAlgorithms'
import { articleVectorId } from './vectorMaintenanceTypes'

export const TOPIC_WINDOW_HOURS = 72
export const TOPIC_MIN_ARTICLES = 2
export const TOPIC_MAX_ARTICLES = 5
export const TOPIC_MIN_SOURCES = 2
export const TOPIC_LIMIT = 20
/** Articles offered to the model for one topic; it keeps at most TOPIC_MAX_ARTICLES of them. */
const GROUP_MAX_ARTICLES = 8
// debt: a starting guess, not a measurement; the 7-day trial calibrates it
const GROUP_SIMILARITY = 0.55

// One host, many independent accounts
const SHARED_HOSTS = new Set(['mp.weixin.qq.com', 'weixin.sogou.com', 'x.com', 'twitter.com'])
const PLACEHOLDER_TITLES = new Set(['', '空白演示', '没有幻灯片标题', 'untitled'])

export interface TopicArticle {
  /** The publisher account and the bookmark together identify the article vector. */
  userId: number
  bookmarkId: number
  uuid: string
  title: string
  url: string
  siteName: string
  byline: string
  publishedAt: string
  textKey: string
}

/** The original site, or the account on a host that many accounts share. */
export function topicSource({ url, byline }: Pick<TopicArticle, 'url' | 'byline'>): string {
  const host = new URL(url).hostname.replace(/^www\./, '')
  // debt: the byline is the author, not the account, because the account is not stored; two authors of one account count twice
  return SHARED_HOSTS.has(host) && byline.trim() ? `${host}/${byline.trim()}` : host
}

export const sourceCount = (articles: Pick<TopicArticle, 'url' | 'byline'>[]) => new Set(articles.map(topicSource)).size

/** Articles a topic may use, without a second copy of one URL. */
export function usableCandidates(articles: TopicArticle[], now: number): TopicArticle[] {
  const seen = new Set<string>()
  return articles.filter(article => {
    const published = Date.parse(article.publishedAt)
    if (!(published <= now && published >= now - TOPIC_WINDOW_HOURS * 3_600_000)) return false
    if (!article.textKey || !URL.canParse(article.url) || PLACEHOLDER_TITLES.has(article.title.trim().toLowerCase())) return false
    const identity = articleIdentity(article.url)
    return !seen.has(identity) && !!seen.add(identity)
  })
}

/** Proposed topics: the articles with the most neighbors first, each with its closest unused neighbors. */
export function groupCandidates(articles: TopicArticle[], vectors: Map<string, number[]>): TopicArticle[][] {
  const items = articles.flatMap(article => {
    const vector = vectors.get(articleVectorId({ userId: article.userId, id: article.bookmarkId }))
    return vector ? [{ article, vector: center(vector) }] : []
  })
  const neighbors: { index: number; similarity: number }[][] = items.map(() => [])
  for (let left = 0; left < items.length; left++) {
    for (let right = left + 1; right < items.length; right++) {
      const similarity = cosineSimilarity(items[left].vector, items[right].vector)
      if (similarity < GROUP_SIMILARITY) continue
      neighbors[left].push({ index: right, similarity })
      neighbors[right].push({ index: left, similarity })
    }
  }

  const used = new Set<number>()
  const groups: TopicArticle[][] = []
  const order = items.map((_, index) => index).sort((a, b) => neighbors[b].length - neighbors[a].length || a - b)
  for (const seed of order) {
    if (groups.length === TOPIC_LIMIT) break
    if (used.has(seed)) continue
    const members = neighbors[seed]
      .filter(({ index }) => !used.has(index))
      .sort((a, b) => b.similarity - a.similarity)
      .slice(0, GROUP_MAX_ARTICLES - 1)
      .map(({ index }) => index)
    const group = [seed, ...members].map(index => items[index].article)
    if (sourceCount(group) < TOPIC_MIN_SOURCES) continue
    for (const index of [seed, ...members]) used.add(index)
    groups.push(group)
  }
  return groups
}

export type Localized = { zh: string; en: string }

export interface MorningTopicArticle extends Omit<TopicArticle, 'textKey'> {
  source: string
  language: 'zh' | 'en'
  description: Localized
}

export interface MorningTopic {
  id: string
  title: Localized
  summary: Localized
  articles: MorningTopicArticle[]
}

export interface TopicBuild {
  generated_at: string
  counts: { candidates: number; without_vector: number; groups: number; declined: number; failed: number }
  topics: MorningTopic[]
}

export interface TopicDraft {
  title: Localized
  summary: Localized
  /** `index` is the article's position in the group that the model received. */
  articles: { index: number; description: Localized }[]
}

export function articleLanguage(text: string): 'zh' | 'en' {
  const letters = text.match(/\p{L}/gu)?.length ?? 0
  const han = text.match(/\p{Script=Han}/gu)?.length ?? 0
  return letters && han / letters >= 0.2 ? 'zh' : 'en'
}

function localized(value: unknown): Localized {
  const { zh, en } = (value ?? {}) as Partial<Record<'zh' | 'en', unknown>>
  if (typeof zh !== 'string' || typeof en !== 'string' || !zh.trim() || !en.trim()) throw new Error('invalid_topic_text')
  return { zh: zh.trim(), en: en.trim() }
}

/** The model's reply for a group of `size` articles; null when it does not see one topic. Throws on an unusable reply. */
export function parseTopicDraft(raw: string, size: number): TopicDraft | null {
  const reply = JSON.parse(raw) as { same_topic?: unknown; title?: unknown; summary?: unknown; articles?: unknown } | null
  if (reply?.same_topic === false) return null
  if (reply?.same_topic !== true || !Array.isArray(reply.articles) || reply.articles.length > TOPIC_MAX_ARTICLES) throw new Error('invalid_topic_reply')
  const seen = new Set<number>()
  const articles = reply.articles.map((entry: { n?: unknown } | null) => {
    const n = entry?.n
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > size || seen.has(n)) throw new Error('invalid_topic_article')
    seen.add(n)
    return { index: n - 1, description: localized(entry) }
  })
  return { title: localized(reply.title), summary: localized(reply.summary), articles }
}
