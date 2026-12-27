import { inject, injectable } from '@/decorators/di'
import type { LazyInstance } from '@/decorators/lazy'
import { GEMINI_AGENT } from '@/const/symbol'
import { morningTopicPrompt } from '@/const/prompt'
import { MorningTopicRepo } from '@/infra/repository/dbMorningTopic'
import type { VertexAIClient, VertexAIConfig } from '@/infra/external/vertexAIClient'
import { BookmarkReadService } from './bookmarkRead'
import { VectorMaintenanceService } from './vectorMaintenance'
import { hashSHA256 } from '@/utils/strings'
import { articleVectorId } from '@/utils/vectorMaintenanceTypes'
import {
  articleLanguage,
  groupCandidates,
  matchTopic,
  parseTopicDraft,
  sourceCount,
  TOPIC_MIN_ARTICLES,
  TOPIC_MIN_SOURCES,
  TOPIC_WINDOW_HOURS,
  topicSource,
  usableCandidates,
  type MorningTopic,
  type TopicArticle,
  type TopicBuild,
  type TopicMatch
} from '@/utils/morningTopic'

const CANDIDATE_LIMIT = 800
const TEXT_CHARS = 6000
const SAVE_DAYS = 90
const SAVE_LIMIT = 100
const MODEL_CONCURRENCY = 4
// 5 batches of a full build must finish inside the trial script's request timeout
const MODEL_TIMEOUT_MS = 50_000

const LOCALIZED = { type: 'OBJECT', properties: { zh: { type: 'STRING' }, en: { type: 'STRING' } }, required: ['zh', 'en'] }
const TOPIC_SCHEMA = {
  type: 'OBJECT',
  properties: {
    same_topic: { type: 'BOOLEAN' },
    title: LOCALIZED,
    summary: LOCALIZED,
    articles: {
      type: 'ARRAY',
      items: { type: 'OBJECT', properties: { n: { type: 'INTEGER' }, zh: { type: 'STRING' }, en: { type: 'STRING' } }, required: ['n', 'zh', 'en'] }
    }
  },
  required: ['same_topic']
} as VertexAIConfig['responseSchema']

const isTopic = (articles: Pick<TopicArticle, 'url' | 'byline'>[]) => articles.length >= TOPIC_MIN_ARTICLES && sourceCount(articles) >= TOPIC_MIN_SOURCES

/** Builds the day's topics from publisher Collections and matches readers to them. It reads only; callers keep the result. */
@injectable()
export class MorningTopicService {
  constructor(
    @inject(MorningTopicRepo) private repo: MorningTopicRepo,
    @inject(VectorMaintenanceService) private vectors: VectorMaintenanceService,
    @inject(BookmarkReadService) private bookmarks: BookmarkReadService,
    @inject(GEMINI_AGENT) private gemini: LazyInstance<VertexAIClient>
  ) {}

  async build(publisherIds: number[], now = Date.now()): Promise<TopicBuild> {
    const rows = await this.repo.getCandidates(publisherIds, new Date(now - TOPIC_WINDOW_HOURS * 3_600_000), new Date(now), CANDIDATE_LIMIT)
    const candidates = usableCandidates(rows, now)
    const vectors = await this.vectors.readArticles(candidates.map(article => ({ userId: article.userId, id: article.bookmarkId })))
    const groups = groupCandidates(candidates, vectors)
    const counts = { candidates: candidates.length, without_vector: candidates.length - vectors.size, groups: groups.length, declined: 0, failed: 0 }
    const topics: MorningTopic[] = []
    for (let start = 0; start < groups.length; start += MODEL_CONCURRENCY) {
      const written = await Promise.allSettled(groups.slice(start, start + MODEL_CONCURRENCY).map(group => this.write(group)))
      for (const result of written) {
        if (result.status === 'rejected') {
          counts.failed++
          console.error('[morning-topic] topic failed', result.reason)
        } else if (result.value) topics.push(result.value)
        else counts.declined++
      }
    }
    return { generated_at: new Date(now).toISOString(), counts, topics }
  }

  getReader(userId: number): Promise<{ email: string; lang: string } | null> {
    return this.repo.getReader(userId)
  }

  /** Matches one reader without a model. `delivered` holds the article URLs of the pieces they already received. */
  async match(userId: number, lang: string, topics: MorningTopic[], delivered: string[], now = Date.now()): Promise<TopicMatch> {
    const saves = await this.repo.getRecentSaves(userId, new Date(now - SAVE_DAYS * 24 * 3_600_000), SAVE_LIMIT)
    const saveIdentity = (save: { bookmarkId: number }) => ({ userId, id: save.bookmarkId })
    const vectors = await this.vectors.readArticles([
      ...saves.map(saveIdentity),
      ...topics.flatMap(topic => topic.articles.map(article => ({ userId: article.userId, id: article.bookmarkId })))
    ])
    const withVectors = saves.map(save => ({ title: save.title, url: save.url, vector: vectors.get(articleVectorId(saveIdentity(save))) }))
    const average = withVectors.some(save => save.vector) ? null : ((await this.vectors.readArticleProfile(userId))?.centered ?? null)
    return matchTopic(topics, vectors, { lang, delivered, saves: withVectors, average })
  }

  /** One grounded topic, or null when the group does not hold one. */
  private async write(group: TopicArticle[]): Promise<MorningTopic | null> {
    const readable = (
      await Promise.all(
        group.map(async article => {
          const text = await this.bookmarks.getBookmarkContent(article.textKey).catch(() => undefined)
          return text?.trim() ? [{ article, text: text.trim() }] : []
        })
      )
    ).flat()
    if (!isTopic(readable.map(({ article }) => article))) return null

    const prompt = readable
      .map(({ article, text }, index) => `Article ${index + 1}\nTitle: ${article.title}\nSource: ${topicSource(article)}\nText:\n${text.slice(0, TEXT_CHARS)}`)
      .join('\n\n---\n\n')
    const reply = await this.gemini().chat(
      [{ role: 'user', parts: [{ text: prompt }] }],
      {
        model: 'gemini-3-flash-preview',
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: TOPIC_SCHEMA,
        abortSignal: AbortSignal.timeout(MODEL_TIMEOUT_MS)
      },
      { systemInstruction: morningTopicPrompt }
    )
    const draft = parseTopicDraft(reply.text, readable.length)
    if (!draft || !isTopic(draft.articles.map(({ index }) => readable[index].article))) return null

    const articles = draft.articles.map(({ index, description }) => {
      const { article, text } = readable[index]
      const { textKey: _textKey, ...shown } = article
      return { ...shown, source: topicSource(article), language: articleLanguage(text), description }
    })
    const identity = articles
      .map(article => article.uuid)
      .sort()
      .join(',')
    return { id: (await hashSHA256(identity)).slice(0, 16), title: draft.title, summary: draft.summary, articles }
  }
}
