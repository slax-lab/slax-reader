import type { PDFDataRangeTransport } from 'pdfjs-dist/types/src/display/api'

export function pdfTransferOptions(size: number) {
  if (size > 0 && size <= 512 * 1024) return { disableRange: true }
  // Limit overfetch on large, sparsely accessed files.
  return {
    disableAutoFetch: true,
    disableStream: true,
    rangeChunkSize: size > 0 && size <= 2 * 1024 * 1024 ? 262144 : 65536
  }
}

/** Warm the first and last chunks in parallel. PDF.js owns the bytes after onDataRange. */
export function createPdfTransfer(
  api: { PDFDataRangeTransport: typeof PDFDataRangeTransport },
  url: string,
  size: number,
  onError: (error: unknown) => void,
  documentId = ''
) {
  const options = pdfTransferOptions(size)
  const chunk = options.rangeChunkSize
  if (!chunk || !Number.isSafeInteger(size) || size <= 0) return { url, ...options }

  const active = new Set<AbortController>()
  const warm = new Map<string, Promise<Uint8Array>>()
  let stopped = false
  let full: Promise<Uint8Array> | undefined

  function abort() {
    stopped = true
    for (const controller of active) controller.abort()
    warm.clear()
    full = undefined
  }
  function fail(error: unknown) {
    if (stopped) return
    abort()
    onError(error)
  }

  async function fetchRange(begin: number, end: number) {
    const controller = new AbortController()
    active.add(controller)
    try {
      const response = await fetch(url, {
        headers: { Range: 'bytes=' + begin + '-' + (end - 1) },
        credentials: 'same-origin',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: controller.signal
      })
      if ([401, 403, 404].includes(response.status)) throw new Error('PDF access denied')
      const etag = response.headers.get('ETag')
      if (documentId && etag && etag !== '"' + documentId + '"') throw new Error('PDF document changed')
      if (response.status === 200 && response.headers.get('Content-Type')?.startsWith('application/pdf')) {
        // A server ignoring Range may return a complete PDF. Consume only one copy.
        if (full) void response.body?.cancel().catch(() => {})
        else
          full = response.arrayBuffer().then(buffer => {
            const bytes = new Uint8Array(buffer)
            if (bytes.length !== size) throw new Error('Unexpected PDF length')
            return bytes
          })
        return (await full).slice(begin, end)
      }
      if (response.status !== 206 || response.headers.get('Content-Range') !== 'bytes ' + begin + '-' + (end - 1) + '/' + size) {
        throw new Error('Unexpected PDF range response (' + response.status + ')')
      }
      const bytes = new Uint8Array(await response.arrayBuffer())
      if (bytes.length !== end - begin) throw new Error('Truncated PDF range')
      return bytes
    } catch (error) {
      controller.abort()
      throw error
    } finally {
      active.delete(controller)
    }
  }

  async function read(begin: number, end: number) {
    if (full) return (await full).slice(begin, end)
    if (stopped) throw new Error('PDF transfer cancelled')
    return fetchRange(begin, end)
  }

  class PdfTransport extends api.PDFDataRangeTransport {
    override requestDataRange(begin: number, end: number) {
      if (stopped) return
      const key = begin + '-' + end
      const bytes = warm.get(key) ?? read(begin, end)
      warm.delete(key)
      void bytes
        .then(data => {
          if (!stopped) this.onDataRange(begin, data)
        })
        .catch(fail)
    }
    override abort() {
      abort()
    }
  }

  const tail = Math.floor((size - 1) / chunk) * chunk
  warm.set('0-' + chunk, read(0, chunk))
  warm.set(tail + '-' + size, read(tail, size))
  for (const bytes of warm.values()) void bytes.catch(fail)
  return { ...options, range: new PdfTransport(size, null, true) }
}
