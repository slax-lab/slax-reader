import { Redis } from '@upstash/redis/cloudflare'
import { singleton } from '../../decorators/di'

class RedisOperation<T> {
  constructor(
    private readonly client: Redis,
    private readonly key: string
  ) {}

  async get(): Promise<T | null> {
    const value = await this.client.get(this.key)
    if (!value) return null

    try {
      return typeof value === 'string' ? (JSON.parse(value) as T) : (value as unknown as T)
    } catch {
      return value as unknown as T
    }
  }

  async consume(): Promise<T | null> {
    const value = await this.client.eval<[], string | T | null>(
      "local value = redis.call('GET', KEYS[1]); if value then redis.call('DEL', KEYS[1]) end; return value",
      [this.key],
      []
    )
    return typeof value === 'string' ? (JSON.parse(value) as T) : value
  }

  async del(): Promise<void> {
    await this.client.del(this.key)
  }

  async getString(): Promise<string> {
    const value = await this.client.get(this.key)
    if (!value) return ''
    return value as string
  }

  async set(value: T): Promise<void> {
    const stringValue = typeof value === 'object' ? JSON.stringify(value) : String(value)
    await this.client.set(this.key, stringValue)
  }

  async setWithExpire(value: T, seconds: number): Promise<void> {
    const stringValue = typeof value === 'object' ? JSON.stringify(value) : String(value)
    await this.client.set(this.key, stringValue, { ex: seconds })
  }

  /** SET NX EX: true when this call created the key. */
  async setIfAbsent(value: T, seconds: number): Promise<boolean> {
    const stringValue = typeof value === 'object' ? JSON.stringify(value) : String(value)
    return (await this.client.set(this.key, stringValue, { nx: true, ex: seconds })) === 'OK'
  }

  async incrementWithInitialExpiry(seconds: number): Promise<number> {
    return this.client.eval<[number], number>("local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end; return n", [this.key], [seconds])
  }

  async deleteIfUnchanged(value: T): Promise<boolean> {
    return (
      (await this.client.eval<[string], number>(
        "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end; return 0",
        [this.key],
        [JSON.stringify(value)]
      )) === 1
    )
  }

  async incr(): Promise<number> {
    return this.client.incr(this.key)
  }

  async incrBy(value: number): Promise<number> {
    return this.client.incrby(this.key, value)
  }

  async incrWithExpire(seconds: number): Promise<number> {
    const value = await this.incr()
    await this.expire(seconds)
    return value
  }

  async incrWithExpireAt(seconds: number): Promise<number> {
    const value = await this.incr()
    await this.expireat(seconds)
    return value
  }

  async delete(): Promise<void> {
    await this.client.del(this.key)
  }

  async exists(): Promise<number> {
    return this.client.exists(this.key)
  }

  async expireat(seconds: number): Promise<void> {
    await this.client.expireat(this.key, seconds)
  }

  async expire(seconds: number): Promise<void> {
    await this.client.expire(this.key, seconds)
  }
}

@singleton()
export class RedisClient {
  private client: Redis

  constructor(env: Env) {
    // Read the credentials here rather than in Redis.fromEnv, so the Worker topology checks see that this code needs them
    this.client = new Redis({ url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN })
  }

  key<T>(key: string): RedisOperation<T> {
    return new RedisOperation<T>(this.client, key)
  }

  userProfile(userId: string) {
    return this.key<Record<string, any>>(`user_profile:${userId}`)
  }

  bookmarkTranslationLock(userBookmarkId: number, version: string, language: string, format: number) {
    return this.key<{ runId: string }>(`bookmark_translation:${userBookmarkId}:${version}:${language}:${format}`)
  }

  bookmarkTranslationRuns(userId: number) {
    return this.key<number>(`bookmark_translation_runs:${userId}`)
  }

  /** Per-user daily count of YouTube article starts, kind = auto | manual. */
  youtubeArticleDaily(userId: number, day: string, kind: 'auto' | 'manual') {
    return this.key<number>(`yt_article:${userId}:${day}:${kind}`)
  }

  /** Site-wide estimated model spend of one UTC day, in micro-dollars. */
  youtubeArticleCost(day: string) {
    return this.key<number>(`yt_article_cost:${day}`)
  }

  /** Short lock so one row is not started twice by parallel polls, the crawl and the sweeper. */
  youtubeArticleStartLock(articleId: number) {
    return this.key<number>(`yt_article_start:${articleId}`)
  }

  /** Set once a day when the site-wide budget is hit, so the alert goes out once. */
  youtubeArticleBudgetAlert(day: string) {
    return this.key<number>(`yt_article_budget_alert:${day}`)
  }

  /** Podcast episodes a user started transcribing on one UTC day. */
  podcastDaily(userId: number, day: string) {
    return this.key<number>(`podcast:${userId}:${day}`)
  }

  /** Site-wide estimated podcast spend (transcription and model) of one UTC day, in micro-dollars. */
  podcastCost(day: string) {
    return this.key<number>(`podcast_cost:${day}`)
  }

  /** Short lock so one episode is not started twice by the crawl, a retry and the sweeper. */
  podcastStartLock(episodeId: number) {
    return this.key<number>(`podcast_start:${episodeId}`)
  }

  /** Set once a day when the podcast budget is hit, so the alert goes out once. */
  podcastBudgetAlert(day: string) {
    return this.key<number>(`podcast_budget_alert:${day}`)
  }

  userImportProcess(userId: number, id: number) {
    return this.key<Record<string, any>>(`user_import_process:${userId}:${id}`)
  }

  userImportSuccess(userId: number, id: number) {
    return this.key<number>(`user_import_success:${userId}:${id}`)
  }

  userImportFailed(userId: number, id: number) {
    return this.key<number>(`user_import_failed:${userId}:${id}`)
  }
}
