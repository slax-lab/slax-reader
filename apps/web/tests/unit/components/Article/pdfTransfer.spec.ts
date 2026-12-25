import { createPdfTransfer, pdfTransferOptions } from '../../../../app/components/Article/Pdf/transfer'
import { PDFDataRangeTransport } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { afterEach, describe, expect, it, vi } from 'vitest'

describe('PDF transfer options', () => {
  it.each([1, 512 * 1024])('uses a single full request for a small file of %i bytes', size => {
    expect(pdfTransferOptions(size)).toEqual({ disableRange: true })
  })

  it.each([512 * 1024 + 1, 2 * 1024 * 1024])('uses bounded range reads for a medium file of %i bytes', size => {
    expect(pdfTransferOptions(size)).toEqual({
      disableAutoFetch: true,
      disableStream: true,
      rangeChunkSize: 262144
    })
  })

  it.each([0, 2 * 1024 * 1024 + 1])('uses smaller ranges for an unknown or large file of %i bytes', size => {
    expect(pdfTransferOptions(size)).toEqual({
      disableAutoFetch: true,
      disableStream: true,
      rangeChunkSize: 65536
    })
  })
})

const api = { PDFDataRangeTransport }
const path = '/api/content/test/pdf'
const digest = 'a'.repeat(64)
const chunk = 256 * 1024
const size = 3 * chunk + 70
const tail = 3 * chunk
const range = (begin: number, end: number) => 'bytes=' + begin + '-' + (end - 1)
const partial = (begin: number, end: number, id = digest) =>
  new Response(new Uint8Array(end - begin), {
    status: 206,
    headers: {
      'Content-Range': 'bytes ' + begin + '-' + (end - 1) + '/' + size,
      ETag: '"' + id + '"'
    }
  })

function setup(id = digest) {
  const pending: Array<{
    url: string
    init: RequestInit
    resolve: (response: Response) => void
    reject: (error: Error) => void
  }> = []
  vi.stubGlobal(
    'fetch',
    (url: string, init: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        pending.push({ url, init, resolve, reject })
        init.signal!.addEventListener('abort', () => reject(new Error('aborted')), { once: true })
      })
  )
  const fail = vi.fn()
  const options = createPdfTransfer(api, path, size, fail, id)
  if (!('range' in options)) throw new Error('Expected a range transport')
  const received = vi.fn()
  options.range.transportReady(received)
  return { pending, fail, received, transport: options.range }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('PDF reader transfer', () => {
  it.each([1, 512 * 1024, 0, -1])('keeps PDF.js URL loading for small or unknown size %i', bytes => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    expect(createPdfTransfer(api, path, bytes, vi.fn(), digest)).toMatchObject({ url: path })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('overlaps aligned first and last reads without a probe or a second fetch for either chunk', async () => {
    const { pending, received, transport, fail } = setup()
    expect(pending.map(p => p.init.headers)).toEqual([{ Range: range(0, chunk) }, { Range: range(tail, size) }])
    transport.requestDataRange(0, chunk)
    pending[1]!.resolve(partial(tail, size))
    pending[0]!.resolve(partial(0, chunk))
    await vi.waitFor(() => expect(received).toHaveBeenCalledOnce())
    transport.requestDataRange(tail, size)
    await vi.waitFor(() => expect(received).toHaveBeenCalledTimes(2))
    expect(received.mock.calls.map(([event]) => [event.begin, event.chunk.length])).toEqual([
      [0, chunk],
      [tail, 70]
    ])
    expect(pending).toHaveLength(2)
    expect(fail).not.toHaveBeenCalled()
    transport.abort()
  })

  it('uses a single complete body from an origin without Range support', async () => {
    const { pending, received, transport } = setup()
    const data = new Uint8Array(size)
    data[chunk] = 41
    for (const req of pending) req.resolve(new Response(data, { headers: { 'Content-Type': 'application/pdf' } }))
    transport.requestDataRange(0, chunk)
    await vi.waitFor(() => expect(received).toHaveBeenCalledOnce())
    transport.requestDataRange(chunk, 2 * chunk)
    await vi.waitFor(() => expect(received).toHaveBeenCalledTimes(2))
    expect(received.mock.calls[1]![0].chunk[0]).toBe(41)
    expect(pending).toHaveLength(2)
    transport.abort()
  })

  it('stops on an access denial and surfaces one failure', async () => {
    const { pending, received, fail, transport } = setup()
    transport.requestDataRange(0, chunk)
    pending[0]!.resolve(new Response(null, { status: 404 }))
    await vi.waitFor(() => expect(fail).toHaveBeenCalledOnce())
    expect(pending.every(p => p.init.signal!.aborted)).toBe(true)
    expect(received).not.toHaveBeenCalled()
  })

  it('sends same-origin credentials without following redirects', () => {
    const { pending, transport } = setup()
    expect(pending.map(p => p.url)).toEqual([path, path])
    for (const { init } of pending) expect(init).toMatchObject({ credentials: 'same-origin', redirect: 'error', referrerPolicy: 'no-referrer' })
    transport.abort()
  })

  it.each(['wrong range', 'wrong digest', 'truncated', 'network'])('reports one failure for a response with %s', async problem => {
    const { pending, received, fail, transport } = setup()
    const response = partial(0, chunk)
    if (problem === 'wrong range') response.headers.set('Content-Range', 'bytes 0-99/100')
    if (problem === 'wrong digest') response.headers.set('ETag', '"other"')
    if (problem === 'truncated') vi.spyOn(response, 'arrayBuffer').mockResolvedValue(new ArrayBuffer(2))
    transport.requestDataRange(0, chunk)
    if (problem === 'network') pending[0]!.reject(new Error('offline'))
    else pending[0]!.resolve(response)
    await vi.waitFor(() => expect(fail).toHaveBeenCalledOnce())
    expect(pending[1]!.init.signal!.aborted).toBe(true)
    expect(received).not.toHaveBeenCalled()
  })

  it('accepts a range without an ETag', async () => {
    const { pending, received, fail, transport } = setup()
    const response = partial(0, chunk)
    response.headers.delete('ETag')
    transport.requestDataRange(0, chunk)
    pending[0]!.resolve(response)
    await vi.waitFor(() => expect(received).toHaveBeenCalledOnce())
    expect(fail).not.toHaveBeenCalled()
    transport.abort()
  })

  it('cancels all warm reads on destroy without triggering a retry prompt', async () => {
    const { pending, received, fail, transport } = setup()
    transport.requestDataRange(0, chunk)
    transport.abort()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(pending.every(p => p.init.signal!.aborted)).toBe(true)
    expect(received).not.toHaveBeenCalled()
    expect(fail).not.toHaveBeenCalled()
  })
})
