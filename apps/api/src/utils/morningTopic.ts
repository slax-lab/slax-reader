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
