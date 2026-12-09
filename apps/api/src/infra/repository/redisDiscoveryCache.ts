import { inject, injectable } from '@/decorators/di'
import type { LazyInstance } from '@/decorators/lazy'
import type { CollectionDiscovery } from '@slax-reader/contracts/collections'
import { RedisClient } from './redisClient'

// Keyed by environment, since a local or beta Worker may share a Redis database with production. Bump the version
// when the cached page's shape changes, so a deploy never serves the old shape.
const pageKey = (environment: string) => `discovery:anonymous:v3:${environment}`
const refreshKey = (environment: string) => `discovery:anonymous:v3:${environment}:refresh`

/** The anonymous Discover page, identical for every visitor without a session. */
@injectable()
export class DiscoveryCacheRepo {
  constructor(@inject(RedisClient) private redis: LazyInstance<RedisClient>) {}

  getAnonymous(environment: string): Promise<CollectionDiscovery | null> {
    return this.redis().key<CollectionDiscovery>(pageKey(environment)).get()
  }

  saveAnonymous(environment: string, page: CollectionDiscovery, seconds: number): Promise<void> {
    return this.redis().key<CollectionDiscovery>(pageKey(environment)).setWithExpire(page, seconds)
  }

  /** True for the single caller allowed to rebuild the page during the next `seconds`. */
  claimAnonymousRefresh(environment: string, seconds: number): Promise<boolean> {
    return this.redis().key<number>(refreshKey(environment)).setIfAbsent(1, seconds)
  }
}
