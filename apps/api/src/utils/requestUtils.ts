import { ErrorParam } from '@/const/err'

export interface normalPage {
  page: number
  size: number
}

export class RequestUtils {
  public static async query<T>(req: Request): Promise<T> {
    const url = new URL(req.url)
    const params = new URLSearchParams(url.search)
    const result: any = {}

    for (const [key, value] of params.entries()) {
      result[key] = value
    }

    return result as T
  }

  public static async form<T>(req: Request): Promise<T> {
    const formData = await req.formData()
    const result: any = {}

    for (const [key, value] of formData.entries()) {
      result[key] = value.toString()
    }

    return result as T
  }

  public static async json<T>(req: Request, maxBytes?: number): Promise<T> {
    if (maxBytes !== undefined) {
      const bytes = await readBoundedBody(req, maxBytes)
      return JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes))
    }
    return req.json()
  }
}

export class BoundedBytes {
  private blocks: Uint8Array[] = []
  private current = new Uint8Array(0)
  private used = 0
  public size = 0

  constructor(private limit: number) {}

  append(value: Uint8Array): void {
    if (value.byteLength > this.limit - this.size) throw ErrorParam()
    let offset = 0
    while (offset < value.byteLength) {
      if (this.used === this.current.length) {
        if (this.current.length) this.blocks.push(this.current)
        this.current = new Uint8Array(Math.min(this.size === 0 ? 4096 : 65536, this.limit - this.size))
        this.used = 0
      }
      const length = Math.min(value.byteLength - offset, this.current.length - this.used)
      this.current.set(value.subarray(offset, offset + length), this.used)
      this.used += length
      this.size += length
      offset += length
    }
  }

  finish(): Uint8Array {
    if (!this.blocks.length) return this.used === this.current.length ? this.current : this.current.slice(0, this.used)
    const result = new Uint8Array(this.size)
    let offset = 0
    for (const block of this.blocks) {
      result.set(block, offset)
      offset += block.length
    }
    result.set(this.current.subarray(0, this.used), offset)
    return result
  }
}

export async function readBoundedBody(request: Request, limit: number): Promise<Uint8Array> {
  const reader = request.body?.getReader()
  if (!reader) throw ErrorParam()
  const output = new BoundedBytes(limit)
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      if (value.byteLength > limit - output.size) {
        void reader.cancel().catch(() => {})
        throw ErrorParam()
      }
      output.append(value)
    }
  } finally {
    reader.releaseLock()
  }
  return output.finish()
}
