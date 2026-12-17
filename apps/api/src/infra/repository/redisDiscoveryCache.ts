import { inject, injectable } from '@/decorators/di'
import type { LazyInstance } from '@/decorators/lazy'
import type { DiscoveryPool } from '@/utils/discoveryRanking'
import type { CollectionDiscovery } from '@slax-reader/contracts/collections'
import { RedisClient } from './redisClient'

// `environment` names one deployment, such as `beta:prod`, since several may share a Redis database. Bump the version
// when a cached shape changes, so a deploy never reads the old shape.
const key = (kind: 'page' | 'pool' | 'refresh', environment: string) => `discovery:${kind}:v4:${environment}`

/** The shared Discover copies: the anonymous page and the viewer-independent pool that signed-in pages start from. */
@injectable()
export class DiscoveryCacheRepo {
  constructor(@inject(RedisClient) private redis: LazyInstance<RedisClient>) {}

  getAnonymous(environment: string): Promise<CollectionDiscovery | null> {
    return this.redis().key<CollectionDiscovery>(key('page', environment)).get()
  }

  getPool(environment: string): Promise<DiscoveryPool | null> {
    return this.redis().key<DiscoveryPool>(key('pool', environment)).get()
  }

  async save(environment: string, copies: { page: CollectionDiscovery; pool: DiscoveryPool }, seconds: number): Promise<void> {
    await Promise.all([
      this.redis().key<CollectionDiscovery>(key('page', environment)).setWithExpire(copies.page, seconds),
      this.redis().key<DiscoveryPool>(key('pool', environment)).setWithExpire(copies.pool, seconds)
    ])
  }

  /** True for the single caller allowed to rebuild the copies during the next `seconds`. */
  claimRefresh(environment: string, seconds: number): Promise<boolean> {
    return this.redis().key<number>(key('refresh', environment)).setIfAbsent(1, seconds)
  }
}
