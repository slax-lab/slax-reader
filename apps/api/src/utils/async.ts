/**
 * 带超时的 Promise 包装器。
 * 在 promise 完成前若超过 ms 毫秒则 reject。
 *
 * 替代常见的 `Promise.race([new Promise(async resolve => ...), timeout])` 反模式，
 * 避免 async executor 吞掉异常。
 */
export function withTimeout<T>(promise: Promise<T>, ms: number, message = 'Operation timed out'): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms)
  })
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer)
  })
}

/**
 * Derives the R2 key of a Content Validation screenshot from its HTML content key, keeping the content path
 * family under `screenshot/` so the bucket's lifecycle rule for that prefix expires it.
 * Example: `html/body/<uuid>.html` -> `screenshot/body/<uuid>.jpg`.
 */
export function deriveScreenshotKey(contentKey: string): string {
  const match = /^html\/([^/]+)\/([^/]+)\.html$/.exec(contentKey)
  if (!match) throw new Error(`Unsupported screenshot content key: ${contentKey}`)
  return `screenshot/${match[1]}/${match[2]}.jpg`
}
