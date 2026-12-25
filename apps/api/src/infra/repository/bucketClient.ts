import { pdfByteRange } from '@slax-reader/contracts/pdf'
import { injectable } from '@/decorators/di'
import { hashSHA256 } from '@/utils/strings'
import { publicFetch } from '@/utils/publicFetch'
import { publicTarget } from '@/utils/publicTargetPolicy'
import { isSafeImageMime } from '@/utils/responseUtils'

@injectable()
export class BucketClient {
  public R2Bucket: globalThis.R2Bucket

  constructor(private env: Env) {
    this.R2Bucket = env.OSS
  }

  /** GET already returns the full object's size and metadata, even for a partial body. */
  public async readPdf(key: string, headOnly: boolean, header: string | null): Promise<R2Object | R2ObjectBody | null> {
    if (headOnly) return this.R2Bucket.head(key)
    if (!header) return this.R2Bucket.get(key)

    // Validate before reading. R2 treats malformed and multi-range Headers as a full GET.
    // Leave clipping to R2 until we know the actual size.
    let range: R2Range
    try {
      const { offset, length } = pdfByteRange(header, Number.MAX_SAFE_INTEGER)!
      range = header.startsWith('bytes=-') ? { suffix: length } : header.endsWith('-') ? { offset } : { offset, length }
    } catch {
      return this.R2Bucket.head(key)
    }
    try {
      return await this.R2Bucket.get(key, { range })
    } catch (error) {
      if (!(error instanceof Error && error.message.endsWith('(10039)'))) throw error
      // Distinguish a rejected end past EOF from an unsatisfiable start.
      const object = await this.R2Bucket.head(key)
      if (!object) return null
      let clipped
      try {
        clipped = pdfByteRange(header, object.size)
      } catch {
        return object
      }
      return this.R2Bucket.get(key, { range: clipped })
    }
  }

  public async putIfKeyExists(key?: string, val?: any): Promise<R2Object | null> {
    if (!key || !val) return null
    return this.R2Bucket.put(key, val)
  }

  public async putRemoteIfKeyExists(url: string, path: string, key?: string): Promise<R2Object | null> {
    if (this.env.RUN_ENV !== 'prod' || !url) return null
    publicTarget(url)
    if (!key) key = await hashSHA256(url)
    const resp = await publicFetch(url, {}, { maxBytes: 5 * 1024 * 1024 })
    const imageMime = resp.headers.get('Content-Type') || ''
    if (!resp.ok || !isSafeImageMime(imageMime)) {
      await resp.body?.cancel()
      return null
    }
    const bytes = await resp.arrayBuffer()
    return this.R2Bucket.put(`${path}/${key}`, bytes, {
      httpMetadata: { contentType: imageMime }
    })
  }

  public deleteIfKeyExists(key: string): Promise<void> {
    if (!key) return Promise.resolve()
    return this.R2Bucket.delete(key)
  }

  public headBookmarkBody(key: string) {
    return this.R2Bucket.head(key)
  }

  public getIfKeyExists(key: string): Promise<R2Object | null> {
    if (!key) return Promise.resolve(null)
    return this.R2Bucket.get(key)
  }
}
