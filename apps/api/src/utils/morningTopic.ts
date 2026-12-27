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
// debt: as above
const MATCH_MINIMUM = 0.35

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

export interface ReaderSave {
  title: string
  url: string
}

export interface TopicMatch {
  topic_id: string | null
  reason: 'saves' | 'average' | 'cold_start' | 'no_match'
  /** The reader's own save closest to the topic. */
  related_save: ReaderSave | null
  scores: { topic_id: string; score: number }[]
}

export interface TopicReader {
  lang: string
  /** Article URLs from pieces the reader already received. A UUID names one Collection's copy, so it cannot identify an article. */
  delivered: string[]
  saves: (ReaderSave & { vector?: number[] })[]
  /** The stored average preference, already centered. */
  average: number[] | null
}

function isOffered(topic: MorningTopic, reader: TopicReader): boolean {
  const known = new Set([...reader.delivered, ...reader.saves.map(save => save.url)].filter(url => URL.canParse(url)).map(url => articleIdentity(url)))
  const repeated = topic.articles.filter(article => known.has(articleIdentity(article.url))).length
  if (repeated * 2 >= topic.articles.length) return false
  // An account without a stored language is not restricted
  const chinese = !reader.lang || reader.lang.toLowerCase().startsWith('zh')
  return chinese || topic.articles.filter(article => article.language === 'en').length >= TOPIC_MIN_ARTICLES
}

/** The direction of the topic's mean article; only cosine reads it, so its length does not matter. */
function topicVector(topic: MorningTopic, vectors: Map<string, number[]>): number[] | null {
  const members = topic.articles.flatMap(article => {
    const vector = vectors.get(articleVectorId({ userId: article.userId, id: article.bookmarkId }))
    return vector ? [center(vector)] : []
  })
  return members.length ? members[0].map((_, axis) => members.reduce((sum, member) => sum + member[axis], 0)) : null
}

/** At most one topic for a reader, from vectors alone. `vectors` holds the topics' article vectors. */
export function matchTopic(topics: MorningTopic[], vectors: Map<string, number[]>, reader: TopicReader): TopicMatch {
  const none: TopicMatch = { topic_id: null, reason: 'no_match', related_save: null, scores: [] }
  const offered = topics.filter(topic => isOffered(topic, reader))
  const saves = reader.saves.flatMap(save => (save.vector ? [{ save, vector: center(save.vector) }] : []))

  if (!saves.length && !reader.average) {
    const sources = (topic: MorningTopic) => new Set(topic.articles.map(article => article.source)).size
    const strongest = [...offered].sort((a, b) => sources(b) - sources(a) || b.articles.length - a.articles.length)[0]
    return strongest ? { ...none, topic_id: strongest.id, reason: 'cold_start' } : none
  }

  const ranked = offered
    .flatMap((topic): { topic: MorningTopic; score: number; save: ReaderSave | null }[] => {
      const vector = topicVector(topic, vectors)
      if (!vector) return []
      if (!saves.length) return [{ topic, score: cosineSimilarity(reader.average!, vector), save: null }]
      const closest = saves
        .map(({ save, vector: saved }) => ({ save, similarity: cosineSimilarity(saved, vector) }))
        .reduce((best, item) => (item.similarity > best.similarity ? item : best))
      return [{ topic, score: closest.similarity, save: closest.save }]
    })
    .sort((a, b) => b.score - a.score)
  const scores = ranked.map(({ topic, score }) => ({ topic_id: topic.id, score }))
  const best = ranked[0]
  if (!best || best.score < MATCH_MINIMUM) return { ...none, scores }
  return { topic_id: best.topic.id, reason: best.save ? 'saves' : 'average', related_save: best.save && { title: best.save.title, url: best.save.url }, scores }
}

export interface MatchRequest {
  user_id: number
  topics: MorningTopic[]
  delivered: string[]
}

const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
const isId = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0

/** An operator's match request, or null. It checks the fields that matching reads; the rest of a topic is display text. */
export function parseMatchRequest(value: unknown): MatchRequest | null {
  if (!isRecord(value) || Object.keys(value).sort().join() !== 'delivered,topics,user_id') return null
  const { user_id, topics, delivered } = value
  if (!isId(user_id) || !Array.isArray(topics) || topics.length > TOPIC_LIMIT || !Array.isArray(delivered) || delivered.length > 1000) return null
  if (!delivered.every(url => typeof url === 'string' && URL.canParse(url))) return null
  const isArticle = (article: unknown) =>
    isRecord(article) &&
    isId(article.userId) &&
    isId(article.bookmarkId) &&
    typeof article.uuid === 'string' &&
    typeof article.url === 'string' &&
    URL.canParse(article.url) &&
    typeof article.source === 'string' &&
    (article.language === 'zh' || article.language === 'en')
  const isTopic = (topic: unknown) =>
    isRecord(topic) &&
    typeof topic.id === 'string' &&
    Array.isArray(topic.articles) &&
    topic.articles.length >= TOPIC_MIN_ARTICLES &&
    topic.articles.length <= TOPIC_MAX_ARTICLES &&
    topic.articles.every(isArticle) &&
    new Set(topic.articles.map(article => article.source)).size >= TOPIC_MIN_SOURCES
  return topics.every(isTopic) ? (value as unknown as MatchRequest) : null
}
