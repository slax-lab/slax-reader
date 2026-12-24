import { beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('@/decorators/di', () => ({ injectable: () => (target: unknown) => target, inject: () => () => undefined, singleton: () => (target: unknown) => target }))
vi.mock('@/utils/publicFetch', () => ({ publicFetch: vi.fn() }))
import { BookmarkService } from '../../src/domain/bookmark'
import { BucketClient } from '@/infra/repository/bucketClient'
import * as paperTitles from '@/infra/external/pdfPaper'
import { publicFetch } from '../../src/utils/publicFetch'
import { pdfFixture } from '../helpers/pdfFixture'
import { pdfWithVisibleTitle, visiblePdfTitle } from '../helpers/pdfTitleFixture'
import { createMockCtx } from '../helpers/mockFactory'
import { getRouter } from '@/di/generated/core/readerRouter'
import { LabService } from '@/domain/lab'

const pdfRevision = new Date('2026-10-23T00:00:00Z')

function wire() {
  const bytes = pdfFixture()
  const object = () => ({
    size: bytes.length,
    customMetadata: { filename: 'test.pdf', sha256: 'a'.repeat(64), source: 'url', text_status: 'ready' },
    body: new Response(bytes).body,
    text: vi.fn()
  })
  const bucket = {
    head: vi.fn().mockResolvedValue(null),
    get: vi.fn().mockImplementation(async (key: string) => (key.startsWith('pdf/meta/') ? { json: async () => ({ text_status: 'ready', pages: 1 }) } : object())),
    put: vi.fn().mockResolvedValue({}),
    delete: vi.fn().mockResolvedValue(undefined)
  }
  const repo = {
    getBookmarkById: vi.fn().mockResolvedValue({ content_key: '' }),
    completePdfBookmark: vi.fn().mockResolvedValue(undefined),
    updatePdfMetadata: vi.fn().mockResolvedValue(undefined)
  }
  const labRepo = { isEnabled: vi.fn().mockResolvedValue(true) }
  const labs = new (LabService as any)(labRepo) as LabService
  const service = Object.assign(Object.create(BookmarkService.prototype), {
    labService: labs,
    bucket: () => new BucketClient({ OSS: bucket } as unknown as Env),
    bucketData: () => ({ R2Bucket: bucket }),
    bookmarkRepo: repo,
    searchService: { clearSearchCache: vi.fn() }
  }) as BookmarkService
  return { service, bucket, repo, bytes, object, labRepo }
}
beforeEach(() => vi.mocked(publicFetch).mockReset())
describe('PDF bookmark persistence', () => {
  it('carries the workflow acquisition revision into new PDF publication', async () => {
    const { service, repo, bytes } = wire()
    const ctx = createMockCtx()
    const expectedRevision = '2026-10-23T00:00:00.000Z'
    ctx.get.mockReturnValue(expectedRevision)
    vi.mocked(publicFetch).mockImplementation(async () => new Response(bytes, { headers: { 'Content-Type': 'application/pdf' } }))
    await service.capturePdf(ctx, 10, 'uuid', 'https://example.com/download')
    expect(repo.completePdfBookmark).toHaveBeenCalledWith(10, expect.anything(), expect.anything(), { clearForkProvenance: true, expectedRevision })
  })
  it('rejects a response-detected extensionless PDF with Labs off before full download or storage', async () => {
    const { service, bucket, repo, bytes, labRepo } = wire()
    labRepo.isEnabled.mockResolvedValue(false)
    vi.mocked(publicFetch).mockResolvedValue(new Response(bytes, { headers: { 'Content-Type': 'application/pdf' } }))
    await expect(service.capturePdf(createMockCtx(), 10, 'uuid', 'https://example.com/download')).rejects.toMatchObject({ name: 'LAB_FEATURE_DISABLED' })
    expect(publicFetch).toHaveBeenCalledTimes(1)
    expect(bucket.put).not.toHaveBeenCalled()
    expect(repo.completePdfBookmark).not.toHaveBeenCalled()
  })
  it('uses the embedded PDF title after extraction instead of the download path', async () => {
    const { service, repo } = wire()
    vi.mocked(publicFetch).mockImplementation(async () => new Response(pdfFixture(['Hello'], [], 'Actual Paper Title'), { headers: { 'Content-Type': 'application/pdf' } }))
    await service.capturePdf(createMockCtx(), 10, 'uuid', 'https://example.com/1234.pdf')
    expect(repo.completePdfBookmark).toHaveBeenCalledWith(
      10,
      expect.objectContaining({ title: 'Actual Paper Title' }),
      expect.anything(),
      expect.objectContaining({ clearForkProvenance: true })
    )
  })
  it('persists a visible first-page title when the online PDF has empty metadata', async () => {
    const { service, repo } = wire()
    vi.mocked(publicFetch).mockImplementation(async () => new Response(pdfWithVisibleTitle(), { headers: { 'Content-Type': 'application/pdf' } }))
    await service.capturePdf(createMockCtx(), 10, 'uuid', 'https://arxiv.org/pdf/2406.00845')
    expect(repo.completePdfBookmark).toHaveBeenCalledWith(
      10,
      expect.objectContaining({ title: visiblePdfTitle }),
      expect.anything(),
      expect.objectContaining({ clearForkProvenance: true })
    )
  })
  it('keeps a newly accepted Info title when the same file is explicitly saved again', async () => {
    const { service, repo, bucket } = wire()
    const bytes = pdfFixture(['Body text'], [], 'Research Notes', undefined, 'Untitled')
    const bookmark = { id: 10, title: 'Research Notes', byline: '', content_key: 'pdf/body/new.pdf' }
    bucket.head.mockResolvedValue({ customMetadata: { filename: '2412.12345.pdf', titlePolicy: '1' } })
    expect(await service.repairCachedPdfMetadata(createMockCtx(), bookmark, bytes)).toBe('Research Notes')
    expect(repo.updatePdfMetadata).not.toHaveBeenCalled()
    expect(bucket.put).not.toHaveBeenCalled()
  })
  it('looks up an ambiguous public capture only once and stores the accepted title', async () => {
    const { service, repo, bucket } = wire()
    vi.mocked(publicFetch).mockImplementation(async url => {
      if (String(url).startsWith('https://export.arxiv.org/')) {
        return new Response('<feed><entry><id>http://arxiv.org/abs/2406.00845v1</id><title>Research Notes</title></entry></feed>')
      }
      return new Response(pdfFixture(['Body'], [], 'Untitled'), { headers: { 'Content-Type': 'application/pdf' } })
    })
    await service.capturePdf(createMockCtx(), 10, 'uuid', 'https://arxiv.org/pdf/2406.00845')
    expect(vi.mocked(publicFetch).mock.calls.filter(([url]) => String(url).startsWith('https://export.arxiv.org/'))).toHaveLength(1)
    expect(repo.completePdfBookmark.mock.calls[0][1].title).toBe('Research Notes')
    expect(bucket.put).toHaveBeenCalledWith('pdf/body/uuid.pdf', expect.anything(), expect.objectContaining({ customMetadata: expect.objectContaining({ titlePolicy: '1' }) }))
  })
  it('repairs a cached filename title from the stored PDF without refetching or replacing any object', async () => {
    const { service, bucket, repo } = wire()
    const bytes = pdfWithVisibleTitle()
    repo.getBookmarkById.mockResolvedValue({ title: '2406.00845', content_key: 'pdf/body/saved.pdf', content_md_key: 'text/pdf/saved.txt', content_word_count: 999 })
    bucket.head.mockResolvedValue({ size: bytes.length, customMetadata: { filename: '2406.00845.pdf' } })
    bucket.get.mockImplementation(async (key: string) =>
      key.startsWith('pdf/meta/')
        ? { json: async () => ({ text_status: 'ready', pages: 10 }) }
        : { size: bytes.length, customMetadata: { filename: '2406.00845.pdf', sha256: 'a'.repeat(64) }, body: new Response(bytes).body }
    )
    expect(await service.capturePdf(createMockCtx(), 10, 'uuid', 'https://arxiv.org/pdf/2406.00845')).toBe(true)
    expect(repo.completePdfBookmark).toHaveBeenCalledWith(10, { title: visiblePdfTitle, status: 'success' }, 'a'.repeat(64), { expectedRevision: undefined })
    const update = repo.completePdfBookmark.mock.calls[0][1]
    expect(update).not.toHaveProperty('alias_title')
    expect(update).not.toHaveProperty('content_md_key')
    expect(update).not.toHaveProperty('content_word_count')
    expect(publicFetch).not.toHaveBeenCalled()
    expect(bucket.put).not.toHaveBeenCalled()
    expect(bucket.delete).not.toHaveBeenCalled()
    expect((service as any).searchService.clearSearchCache).toHaveBeenCalledOnce()
  })
  it('keeps cached titles and successful state if title discovery is unavailable', async () => {
    const { service, bucket, repo } = wire()
    const bytes = new TextEncoder().encode('%PDF-unreadable')
    repo.getBookmarkById.mockResolvedValue({ title: 'Existing Title', content_key: 'pdf/body/saved.pdf', content_md_key: '' })
    bucket.get.mockImplementation(async (key: string) =>
      key.startsWith('pdf/meta/') ? { json: async () => ({ text_status: 'empty', pages: 1 }) } : { size: bytes.length, customMetadata: {}, body: new Response(bytes).body }
    )
    expect(await service.capturePdf(createMockCtx(), 10, 'uuid', 'https://example.com/cached.pdf')).toBe(true)
    expect(repo.completePdfBookmark.mock.calls[0][1]).not.toHaveProperty('title')
    expect(repo.completePdfBookmark.mock.calls[0][1].status).toBe('success')
    expect(bucket.put).not.toHaveBeenCalled()
  })
  it.each(['application/pdf', 'APPLICATION/PDF', 'application/pdf; charset=binary'])(
    'detects extensionless responses from %s and persists original plus AI text before type completion',
    async mediaType => {
      const { service, bucket, repo, bytes } = wire()
      vi.mocked(publicFetch).mockImplementation(async () => new Response(bytes, { headers: { 'Content-Type': mediaType, 'Content-Length': String(bytes.length) } }))
      expect(await service.capturePdf(createMockCtx(), 10, 'uuid', 'https://example.com/download?id=1')).toBe(true)
      expect(publicFetch).toHaveBeenCalledTimes(2)
      expect(bucket.put.mock.calls[0][0]).toBe('pdf/body/uuid.pdf')
      expect(bucket.put.mock.calls[1][0]).toBe('text/pdf/uuid.txt')
      expect(repo.completePdfBookmark).toHaveBeenCalledWith(
        10,
        expect.objectContaining({ content_md_key: 'text/pdf/uuid.txt', status: 'success' }),
        expect.stringMatching(/^[a-f0-9]{64}$/),
        expect.objectContaining({ clearForkProvenance: true })
      )
    }
  )
  it('cancels HTML probes and retains the HTML capture path', async () => {
    const { service, bucket } = wire()
    vi.mocked(publicFetch).mockResolvedValue(new Response('<p>Article</p>', { headers: { 'Content-Type': 'text/html' } }))
    expect(await service.capturePdf(createMockCtx(), 10, 'uuid', 'https://example.com')).toBe(false)
    expect(bucket.put).not.toHaveBeenCalled()
  })
  it.each(['application/octet-stream', '', 'text/html', 'application/pdfx', 'text/plain; note=application/pdf'])(
    'does not classify HTML from misleading URLs or Content-Type %s',
    async mediaType => {
      const { service, bucket, labRepo } = wire()
      labRepo.isEnabled.mockResolvedValue(false)
      vi.mocked(publicFetch).mockImplementation(async () => new Response('<p>Ordinary article</p>', { headers: mediaType ? { 'Content-Type': mediaType } : {} }))
      for (const url of ['https://example.com/file.pdf', 'https://arxiv.org/pdf/2608.00046', 'https://example.com/download']) {
        expect(await service.capturePdf(createMockCtx(), 10, 'uuid', url)).toBe(false)
      }
      expect(labRepo.isEnabled).not.toHaveBeenCalled()
      expect(bucket.put).not.toHaveBeenCalled()
    }
  )
  it.each(['application/octet-stream', ''])('identifies actual PDF file signatures when Content-Type is %s', async mediaType => {
    const { service, bytes, repo } = wire()
    vi.mocked(publicFetch).mockImplementation(async () => new Response(bytes, { headers: mediaType ? { 'Content-Type': mediaType } : {} }))
    expect(await service.capturePdf(createMockCtx(), 10, 'uuid', 'https://example.com/download')).toBe(true)
    expect(repo.completePdfBookmark).toHaveBeenCalled()
  })
  it('identifies PDF signatures split between short response chunks', async () => {
    const { service, bytes } = wire()
    vi.mocked(publicFetch)
      .mockResolvedValueOnce(
        new Response(
          new ReadableStream({
            start(controller) {
              controller.enqueue(bytes.subarray(0, 3))
              controller.enqueue(bytes.subarray(3, 8))
              controller.close()
            }
          })
        )
      )
      .mockResolvedValueOnce(new Response(bytes))
    expect(await service.capturePdf(createMockCtx(), 10, 'uuid', 'https://example.com/download')).toBe(true)
  })
  it('persists embedded authors for the existing detail and AI paths', async () => {
    const { service, repo } = wire()
    vi.mocked(publicFetch).mockImplementation(async () => new Response(pdfFixture(['Hello'], [], 'Paper', 'Jane Doe'), { headers: { 'Content-Type': 'application/pdf' } }))
    await service.capturePdf(createMockCtx(), 10, 'uuid', 'https://example.com/download')
    expect(repo.completePdfBookmark).toHaveBeenCalledWith(
      10,
      expect.objectContaining({ byline: 'Jane Doe' }),
      expect.anything(),
      expect.objectContaining({ clearForkProvenance: true })
    )
  })
  it('cancels a PDF response when Labs rejects before reading the body', async () => {
    const { service, labRepo } = wire()
    labRepo.isEnabled.mockResolvedValue(false)
    const pull = vi.fn()
    const cancel = vi.fn()
    vi.mocked(publicFetch).mockResolvedValue(new Response(new ReadableStream({ pull, cancel }, { highWaterMark: 0 }), { headers: { 'Content-Type': 'application/pdf' } }))
    await expect(service.capturePdf(createMockCtx(), 10, 'uuid', 'https://example.com/download')).rejects.toMatchObject({ name: 'LAB_FEATURE_DISABLED' })
    expect(pull).not.toHaveBeenCalled()
    expect(cancel).toHaveBeenCalledOnce()
  })
  it('rejects an unsuccessful PDF response and malformed advertised PDF bytes', async () => {
    const { service, bucket } = wire()
    vi.mocked(publicFetch).mockResolvedValueOnce(new Response('Unavailable', { status: 404, headers: { 'Content-Type': 'application/pdf' } }))
    await expect(service.capturePdf(createMockCtx(), 10, 'uuid', 'https://example.com/download')).rejects.toThrow('PDF download failed')
    vi.mocked(publicFetch).mockImplementation(async () => new Response('<html>Error</html>', { headers: { 'Content-Type': 'application/pdf' } }))
    await expect(service.capturePdf(createMockCtx(), 10, 'uuid', 'https://example.com/download')).rejects.toThrow('Invalid PDF file')
    expect(bucket.put).not.toHaveBeenCalled()
  })
  it('does not classify failed requests by their URL suffix', async () => {
    const { service, labRepo } = wire()
    vi.mocked(publicFetch)
      .mockRejectedValueOnce(new Error('Network failure'))
      .mockResolvedValueOnce(new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/html' } }))
    expect(await service.capturePdf(createMockCtx(), 10, 'uuid', 'https://example.com/file.pdf')).toBe(false)
    expect(await service.capturePdf(createMockCtx(), 10, 'uuid', 'https://example.com/file.pdf')).toBe(false)
    expect(labRepo.isEnabled).not.toHaveBeenCalled()
  })
  it('bounds decoded bytes rather than the compressed response length', async () => {
    const { service, bytes } = wire()
    vi.mocked(publicFetch).mockImplementation(
      async () => new Response(bytes, { headers: { 'Content-Type': 'application/pdf', 'Content-Encoding': 'gzip', 'Content-Length': '10' } })
    )
    expect(await service.capturePdf(createMockCtx(), 10, 'uuid', 'https://example.com/download')).toBe(true)
  })
  it('persists intact bytes before PDF.js takes ownership of the buffer', async () => {
    const { service, bucket, bytes } = wire()
    let saved: Uint8Array | undefined
    bucket.put.mockImplementation(async (key: string, value: unknown) => {
      if (key.endsWith('.pdf')) saved = new Uint8Array(value as Uint8Array)
      return {}
    })
    vi.mocked(publicFetch).mockImplementation(async () => new Response(bytes, { headers: { 'Content-Type': 'application/pdf' } }))
    await service.capturePdf(createMockCtx(), 10, 'uuid', 'https://example.com/download')
    expect(saved).toEqual(bytes)
  })
  it('keeps preview available when text extraction fails', async () => {
    const { service, bucket, repo } = wire()
    vi.mocked(publicFetch).mockImplementation(async () => new Response('%PDF-invalid', { headers: { 'Content-Type': 'application/pdf' } }))
    expect(await service.capturePdf(createMockCtx(), 10, 'uuid', 'https://example.com/download')).toBe(true)
    expect(bucket.put).toHaveBeenCalledWith('pdf/meta/uuid.json', JSON.stringify({ text_status: 'failed', pages: 0 }), expect.anything())
    expect(repo.completePdfBookmark).toHaveBeenCalledWith(
      10,
      expect.objectContaining({ content_key: 'pdf/body/uuid.pdf', content_md_key: '', status: 'success' }),
      expect.anything(),
      expect.objectContaining({ clearForkProvenance: true })
    )
    expect(bucket.delete).not.toHaveBeenCalled()
  })
  it('retains fixed-key objects for an owned retry after database failure', async () => {
    const { service, bucket, repo, bytes } = wire()
    repo.completePdfBookmark.mockRejectedValue(new Error('db failed'))
    vi.mocked(publicFetch).mockImplementation(async () => new Response(bytes, { headers: { 'Content-Type': 'application/pdf', 'Content-Length': String(bytes.length) } }))
    await expect(service.capturePdf(createMockCtx(), 10, 'uuid', 'https://example.com/file.pdf')).rejects.toThrow('db failed')
    expect(bucket.delete).not.toHaveBeenCalled()
  })
  it('does not refetch or replace an already saved PDF on retry', async () => {
    const { service, bucket, repo, object } = wire()
    bucket.head.mockResolvedValue(object())
    repo.getBookmarkById.mockResolvedValue({ content_key: 'pdf/body/uuid.pdf', content_md_key: 'text/pdf/uuid.txt' })
    expect(await service.capturePdf(createMockCtx(), 10, 'uuid', 'https://example.com/file.pdf')).toBe(true)
    bucket.head.mockResolvedValue(object())
    expect(publicFetch).not.toHaveBeenCalled()
    expect(bucket.put).not.toHaveBeenCalled()
  })
  it('finishes accepted upload extraction and metadata titles after PDF Labs is disabled', async () => {
    const { service, bucket, repo, labRepo } = wire()
    const bytes = pdfFixture(['Uploaded text'], [], 'Uploaded Document Title')
    labRepo.isEnabled.mockResolvedValue(false)
    repo.getBookmarkById.mockResolvedValue({ content_key: 'pdf/body/saved.pdf', content_md_key: '' })
    bucket.head.mockResolvedValue({ size: bytes.length, customMetadata: { source: 'upload', filename: 'upload.pdf' } })
    bucket.get.mockImplementation(async (key: string) =>
      key.startsWith('pdf/meta/')
        ? { json: async () => ({ text_status: 'pending', pages: 0 }) }
        : { size: bytes.length, customMetadata: { source: 'upload', filename: 'upload.pdf' }, body: new Response(bytes).body }
    )
    expect(await service.capturePdf(createMockCtx(), 10, 'uuid', 'slax-pdf://7/hash')).toBe(true)
    expect(publicFetch).not.toHaveBeenCalled()
    expect(bucket.put.mock.calls.map(call => call[0])).toEqual(['text/pdf/saved.txt', 'pdf/meta/saved.json'])
    expect(repo.completePdfBookmark).toHaveBeenCalledWith(
      10,
      expect.objectContaining({ title: 'Uploaded Document Title', content_key: 'pdf/body/saved.pdf' }),
      expect.anything(),
      expect.objectContaining({ clearForkProvenance: false, expectedRevision: undefined })
    )
    expect(repo.completePdfBookmark.mock.calls[0][1]).not.toHaveProperty('alias_title')
  })
  it('replaces an orphan conventional PDF during its owned capture retry', async () => {
    const { service, bucket, repo, bytes, object } = wire()
    const ctx = createMockCtx()
    ctx.get.mockReturnValue(pdfRevision.toISOString())
    bucket.head.mockResolvedValue(object())
    vi.mocked(publicFetch).mockImplementation(async () => new Response(bytes, { headers: { 'Content-Type': 'application/pdf' } }))
    expect(await service.capturePdf(ctx, 10, 'uuid', 'https://example.com/file.pdf')).toBe(true)
    expect(bucket.put.mock.calls[0][0]).toBe('pdf/body/uuid.pdf')
    expect(repo.completePdfBookmark).toHaveBeenCalledWith(
      10,
      expect.objectContaining({ status: 'success' }),
      expect.any(String),
      expect.objectContaining({ expectedRevision: pdfRevision.toISOString() })
    )
    expect(bucket.delete).not.toHaveBeenCalled()
  })
  it('reacquires bytes for a converted legacy PDF reserved at its new fixed key', async () => {
    const { service, bucket, repo, bytes } = wire()
    repo.getBookmarkById.mockResolvedValue({ content_key: 'pdf/body/fresh.pdf', content_md_key: '', pdf_document_id: null })
    bucket.get.mockResolvedValue(null)
    vi.mocked(publicFetch).mockImplementation(async () => new Response(bytes, { headers: { 'Content-Type': 'application/pdf' } }))
    expect(await service.capturePdf(createMockCtx(), 10, 'relation-uuid', 'https://example.com/file.pdf')).toBe(true)
    expect(bucket.put.mock.calls[0][0]).toBe('pdf/body/fresh.pdf')
    expect(repo.completePdfBookmark).toHaveBeenCalledWith(10, expect.objectContaining({ content_key: 'pdf/body/fresh.pdf' }), expect.any(String), expect.anything())
  })
  it('does not reacquire a missing published PDF that already has extracted text', async () => {
    const { service, bucket, repo } = wire()
    repo.getBookmarkById.mockResolvedValue({ content_key: 'pdf/body/saved.pdf', content_md_key: 'text/pdf/saved.txt' })
    bucket.get.mockResolvedValue(null)
    await expect(service.capturePdf(createMockCtx(), 10, 'saved', 'https://example.com/file.pdf')).rejects.toThrow('Stored PDF file is unavailable')
    expect(publicFetch).not.toHaveBeenCalled()
    expect(bucket.put).not.toHaveBeenCalled()
  })
  it('does not refetch a published scanned PDF whose body is missing but extraction state remains', async () => {
    const { service, bucket, repo } = wire()
    repo.getBookmarkById.mockResolvedValue({ content_key: 'pdf/body/scanned.pdf', content_md_key: '' })
    bucket.get.mockImplementation(async (key: string) => (key === 'pdf/meta/scanned.json' ? { json: async () => ({ text_status: 'empty', pages: 2 }) } : null))
    bucket.head.mockImplementation(async (key: string) => (key === 'pdf/meta/scanned.json' ? { size: 100 } : null))
    await expect(service.capturePdf(createMockCtx(), 10, 'scanned', 'https://example.com/file.pdf')).rejects.toThrow('Stored PDF file is unavailable')
    expect(publicFetch).not.toHaveBeenCalled()
    expect(bucket.put).not.toHaveBeenCalled()
  })
  it('never decodes PDF binary through the HTML content getter', async () => {
    const { service, bucket } = wire()
    expect(await service.getBookmarkContent('pdf/body/uuid.pdf')).toBeUndefined()
    expect(bucket.get).not.toHaveBeenCalled()
  })
  it('blocks empty PDF AI input before returning a model request', async () => {
    const { service } = wire()
    Object.assign(service, { getBookmarkId: async () => 10, getBookmarkById: async () => ({ content_key: 'pdf/body/uuid.pdf', content_md_key: '' }) })
    await expect(service.getBookmarkTitleContent(createMockCtx(), { bmUId: 'uuid' })).rejects.toMatchObject({ name: 'PDF_TEXT_UNAVAILABLE' })
  })
})
describe('PDF upload', () => {
  it('rejects anonymous uploads before resolving the controller', async () => {
    const resolve = vi.fn()
    const router = getRouter({ resolve } as never)
    await expect(
      router.fetch(new Request('https://reader.test/v1/bookmark/upload_pdf', { method: 'POST', body: pdfFixture() }), createMockCtx({ userId: 0 }))
    ).rejects.toMatchObject({ errCode: 401 })
    expect(resolve).not.toHaveBeenCalled()
  })
  function uploadWire(existing = false) {
    const value = wire()
    const create = vi.fn().mockResolvedValue({ id: 10, status: 'pending', updated_at: pdfRevision, content_key: existing ? 'pdf/body/saved.pdf' : '' })
    value.repo.getBookmarkById.mockResolvedValue({ status: 'pending', updated_at: pdfRevision, content_key: existing ? 'pdf/body/saved.pdf' : '' })
    Object.assign(value.service, {
      createBookmarkBase: create,
      crawlService: {
        createWorkflow: vi.fn(),
        claimCapture: vi.fn().mockResolvedValue(true),
        ownsCapture: vi.fn().mockResolvedValue(true),
        setCaptureStatus: vi.fn().mockResolvedValue(true)
      }
    })
    Object.assign(value.repo, {
      getUserBookmarkWithDetail: vi.fn().mockResolvedValue({ uuid: 'saved' }),
      updateBookmarkStatus: vi.fn(),
      casBookmarkStatus: vi.fn().mockResolvedValue(true)
    })
    return { ...value, create }
  }
  it('rejects upload with Labs off before consuming its body or creating rows', async () => {
    const { service, create, bucket, labRepo } = uploadWire()
    labRepo.isEnabled.mockResolvedValue(false)
    const pull = vi.fn()
    const body = new ReadableStream<Uint8Array>({ pull }, { highWaterMark: 0 })
    await expect(service.uploadPdf(createMockCtx(), new Request('https://example.com/upload', { method: 'POST', body, duplex: 'half' } as RequestInit))).rejects.toMatchObject({
      name: 'LAB_FEATURE_DISABLED'
    })
    expect(pull).not.toHaveBeenCalled()
    expect(create).not.toHaveBeenCalled()
    expect(bucket.put).not.toHaveBeenCalled()
    await body.cancel()
  })
  it('hands a publisher-supplied publication time to the extraction workflow, and drops it for other users', async () => {
    for (const [allowed, expected] of [
      ['7', '2026-11-10T08:00:00.000Z'],
      ['8', undefined]
    ] as const) {
      const { service, bucket } = uploadWire()
      bucket.head.mockResolvedValue(null)
      bucket.get.mockResolvedValue({ json: async () => ({ text_status: 'pending', pages: 0 }) })
      bucket.put.mockImplementation(async (key: string) => {
        if (key.endsWith('.pdf')) bucket.head.mockResolvedValue({ size: 100, customMetadata: { source: 'upload' } })
        return {}
      })
      const ctx = createMockCtx({ userId: 7 })
      ctx.env.PUBLISHER_USER_IDS = allowed
      await service.uploadPdf(ctx, new Request('https://example.com/upload?filename=a.pdf&published_at=2026-11-10T16:00:00%2B08:00', { method: 'POST', body: pdfFixture() }))
      const params = (service as any).crawlService.createWorkflow.mock.calls[0][1]
      expect(params.publishedAt).toBe(expected)
    }
  })
  it('applies a publisher-supplied publication time when the uploaded PDF is already saved', async () => {
    const { service, create, repo } = uploadWire()
    create.mockResolvedValue({ id: 10, status: 'success', updated_at: pdfRevision, content_key: 'pdf/body/saved.pdf', title: 'Saved', byline: '', target_url: 'slax-pdf://7/x' })
    const setOwnerPublishedAt = vi.fn().mockResolvedValue(1)
    Object.assign(repo, { setOwnerPublishedAt })
    Object.assign(service, { bookmarkData: repo, processCachedBookmark: vi.fn().mockResolvedValue('Saved') })
    const ctx = createMockCtx({ userId: 7 })
    ctx.env.PUBLISHER_USER_IDS = '7'
    await service.uploadPdf(ctx, new Request('https://example.com/upload?published_at=2026-11-10T08:00:00Z', { method: 'POST', body: pdfFixture() }))
    expect(setOwnerPublishedAt).toHaveBeenCalledExactlyOnceWith(10, 7, new Date('2026-11-10T08:00:00Z'))
  })
  it('creates a private filename-titled PDF and schedules text extraction after storage', async () => {
    const { service, create, bucket, repo } = uploadWire()
    bucket.head.mockResolvedValue(null)
    bucket.get.mockResolvedValue({ json: async () => ({ text_status: 'pending', pages: 0 }) })
    // Descriptor reads require the newly stored object's head.
    bucket.put.mockImplementation(async (key: string) => {
      if (key.endsWith('.pdf')) bucket.head.mockResolvedValue({ size: 100, customMetadata: { source: 'upload' } })
      return {}
    })
    const result = await service.uploadPdf(
      createMockCtx({ userId: 7 }),
      new Request('https://example.com/upload?filename=%E6%B5%8B%E8%AF%95.pdf', { method: 'POST', body: pdfFixture() })
    )
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ privateUser: 7, type: 2, title: '测试', targetUrl: expect.stringMatching(/^slax-pdf:\/\/7\/[a-f0-9]{64}$/) }))
    expect(result.bookmark_uid).toBe('saved')
    expect(repo.completePdfBookmark).toHaveBeenCalledWith(
      10,
      expect.objectContaining({ content_md_key: '', status: 'pending' }),
      expect.anything(),
      expect.objectContaining({ clearForkProvenance: true })
    )
    expect((service as any).crawlService.createWorkflow).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ url: expect.stringMatching(/^slax-pdf:/) }),
      3,
      expect.anything()
    )
  })
  it('persists and returns the embedded title before the upload is acknowledged, with text still pending', async () => {
    const { service, bucket, repo } = uploadWire()
    bucket.get.mockResolvedValue({ json: async () => ({ text_status: 'pending', pages: 0 }) })
    let saved: Uint8Array | undefined
    bucket.put.mockImplementation(async (key: string, value: unknown) => {
      if (key.endsWith('.pdf')) {
        saved = new Uint8Array(value as Uint8Array)
        bucket.head.mockResolvedValue({ size: saved.length, customMetadata: { source: 'upload', filename: 'download.pdf' } })
      }
      return {}
    })
    const bytes = pdfFixture(['Text is extracted later'], [], 'Info Title', undefined, ' 实际 PDF 标题 ')
    const original = bytes.slice()
    const ctx = createMockCtx({ userId: 7, hashIds: { encodeId: (id: number) => id + 1000 } })
    const result = await service.uploadPdf(ctx, new Request('https://reader.test/upload?filename=download.pdf', { method: 'POST', body: bytes }))
    expect(result).toEqual({ bookmark_id: 1010, bookmark_uid: 'saved', title: '实际 PDF 标题' })
    expect(saved).toEqual(original)
    expect(repo.completePdfBookmark).toHaveBeenCalledWith(
      10,
      expect.objectContaining({ title: '实际 PDF 标题', content_md_key: '', status: 'pending' }),
      expect.anything(),
      expect.objectContaining({ clearForkProvenance: true })
    )
    expect(repo.completePdfBookmark.mock.calls[0][1]).not.toHaveProperty('alias_title')
    expect(bucket.put).toHaveBeenCalledWith('pdf/meta/saved.json', JSON.stringify({ text_status: 'pending', pages: 0 }), expect.anything())
    expect((service as any).crawlService.createWorkflow).toHaveBeenCalledOnce()
  })
  it('keeps the stored title and user alias on duplicate upload instead of replacing them with a new filename', async () => {
    const { service, create, bucket, object } = uploadWire(true)
    create.mockResolvedValue({ id: 10, status: 'pending', updated_at: pdfRevision, content_key: 'pdf/body/saved.pdf', title: 'Stored Metadata Title' })
    bucket.head.mockResolvedValue(object())
    const result = await service.uploadPdf(createMockCtx(), new Request('https://reader.test/upload?filename=other-name.pdf', { method: 'POST', body: pdfFixture() }))
    expect(result.title).toBe('Stored Metadata Title')
    expect(bucket.put).not.toHaveBeenCalled()
  })
  it('repairs an older filename title on explicit duplicate save without replacing bytes or extraction state', async () => {
    const { service, create, bucket, repo, object } = uploadWire(true)
    create.mockResolvedValue({ id: 10, status: 'pending', updated_at: pdfRevision, content_key: 'pdf/body/saved.pdf', title: 'download' })
    bucket.head.mockResolvedValue(object())
    const result = await service.uploadPdf(
      createMockCtx(),
      new Request('https://reader.test/upload?filename=download.pdf', { method: 'POST', body: pdfFixture(['Text'], [], 'Actual Paper Title', 'Jane Doe') })
    )
    expect(result.title).toBe('Actual Paper Title')
    expect(repo.completePdfBookmark).toHaveBeenCalledWith(
      10,
      { title: 'Actual Paper Title', byline: 'Jane Doe', status: 'success' },
      expect.any(String),
      expect.objectContaining({ expectedRevision: pdfRevision.toISOString() })
    )
    expect(bucket.put).not.toHaveBeenCalled()
    expect((service as any).crawlService.createWorkflow).not.toHaveBeenCalled()
  })
  it('completed duplicate upload repairs supplied bytes and disables tag/overview generation in the cached workflow', async () => {
    const { service, create, repo } = uploadWire()
    create.mockResolvedValue({
      id: 10,
      status: 'success',
      updated_at: pdfRevision,
      content_key: 'pdf/body/saved.pdf',
      title: 'download',
      byline: '',
      target_url: 'slax-pdf://7/hash',
      private_user: 7
    })
    repo.getUserBookmarkWithDetail.mockResolvedValue({ uuid: 'saved' })
    ;(service as any).crawlService.createWorkflow.mockResolvedValue(undefined)
    const result = await service.uploadPdf(
      createMockCtx({ userId: 7 }),
      new Request('https://reader.test/upload?filename=download.pdf', { method: 'POST', body: pdfFixture(['Text'], [], 'Actual Paper Title', 'Jane Doe') })
    )
    expect(result).toMatchObject({ bookmark_uid: 'saved', title: 'Actual Paper Title' })
    expect(repo.updatePdfMetadata).toHaveBeenCalledWith(10, { title: 'Actual Paper Title', byline: 'Jane Doe' })
    const createWorkflow = (service as any).crawlService.createWorkflow
    expect(createWorkflow).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ skipParse: true, ignoreGenerateTag: true }), 3, expect.anything())
    expect(createWorkflow.mock.calls[0][1]).not.toHaveProperty('repairPdfMetadata')
  })

  it('completed duplicate upload still returns the committed save when cached workflow admission is exhausted', async () => {
    const { service, create, repo } = uploadWire()
    create.mockResolvedValue({
      id: 10,
      status: 'success',
      updated_at: pdfRevision,
      content_key: 'pdf/body/saved.pdf',
      title: 'download',
      byline: '',
      target_url: 'slax-pdf://7/hash',
      private_user: 7
    })
    repo.getUserBookmarkWithDetail.mockResolvedValue({ uuid: 'saved' })
    ;(service as any).crawlService.createWorkflow.mockRejectedValue(new Error('admission unavailable'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const result = await service.uploadPdf(
        createMockCtx({ userId: 7 }),
        new Request('https://reader.test/upload?filename=download.pdf', { method: 'POST', body: pdfFixture(['Text'], [], 'Actual Paper Title', 'Jane Doe') })
      )
      expect(result).toMatchObject({ bookmark_uid: 'saved', title: 'Actual Paper Title' })
      expect(log).toHaveBeenCalledWith('Cached bookmark post-processing admission failed', { bookmarkId: 10 }, expect.any(Error))
    } finally {
      log.mockRestore()
    }
  })

  it('returns a filename fallback when metadata is unreadable without blocking original-file storage', async () => {
    const { service, repo } = uploadWire()
    const result = await service.uploadPdf(createMockCtx(), new Request('https://reader.test/upload?filename=fallback.pdf', { method: 'POST', body: '%PDF-invalid' }))
    expect(result.title).toBe('fallback')
    expect(repo.completePdfBookmark).toHaveBeenCalledWith(
      10,
      expect.objectContaining({ title: 'fallback', content_md_key: '', status: 'pending' }),
      expect.anything(),
      expect.objectContaining({ clearForkProvenance: true })
    )
  })
  it('reuses duplicate uploads without replacing files or restarting completed extraction', async () => {
    const { service, bucket, object } = uploadWire(true)
    bucket.head.mockResolvedValue(object())
    expect((await service.uploadPdf(createMockCtx(), new Request('https://example.com/upload?filename=new.pdf', { method: 'POST', body: pdfFixture() }))).bookmark_uid).toBe(
      'saved'
    )
    expect(bucket.put).not.toHaveBeenCalled()
    expect((service as any).crawlService.createWorkflow).not.toHaveBeenCalled()
  })
  it('guards failure handling when the owned storage write returns no acknowledgement', async () => {
    const { service, bucket, repo } = uploadWire()
    bucket.put.mockResolvedValue(null as never)
    await expect(service.uploadPdf(createMockCtx(), new Request('https://example.com/upload', { method: 'POST', body: pdfFixture() }))).rejects.toThrow('already in progress')
    expect(bucket.put).toHaveBeenCalledTimes(1)
    expect((service as any).crawlService.setCaptureStatus).toHaveBeenCalledWith(expect.anything(), 10, 'failed')
    expect(bucket.delete).not.toHaveBeenCalled()
    expect((repo as any).updateBookmarkStatus).not.toHaveBeenCalled()
    expect(repo.completePdfBookmark).not.toHaveBeenCalled()
  })
  it('rejects an unclaimed duplicate upload before touching its in-progress file', async () => {
    const { service, bucket, repo, object } = uploadWire()
    bucket.head.mockResolvedValue(object())
    ;(service as any).crawlService.claimCapture.mockResolvedValue(false)
    await expect(service.uploadPdf(createMockCtx(), new Request('https://example.com/upload', { method: 'POST', body: pdfFixture() }))).rejects.toThrow('already in progress')
    expect(bucket.put).not.toHaveBeenCalled()
    expect(bucket.delete).not.toHaveBeenCalled()
    expect((repo as any).updateBookmarkStatus).not.toHaveBeenCalled()
  })
  it('claims the admitted revision before writing bytes and queues only the published pending revision', async () => {
    const { service, bucket, repo } = uploadWire()
    const crawl = (service as any).crawlService
    const publishedRevision = new Date(pdfRevision.getTime() + 1000)
    const published = { id: 10, status: 'pending', updated_at: publishedRevision, content_key: 'pdf/body/saved.pdf', content_md_key: '' }
    repo.getBookmarkById.mockResolvedValue(published)
    bucket.get.mockResolvedValue({ json: async () => ({ text_status: 'pending', pages: 0 }) })
    bucket.put.mockImplementation(async (key: string) => {
      if (key.endsWith('.pdf')) bucket.head.mockResolvedValue({ size: 100, customMetadata: { source: 'upload' } })
      return {}
    })
    const ctx = createMockCtx()
    await service.uploadPdf(ctx, new Request('https://reader.test/upload', { method: 'POST', body: pdfFixture() }))
    expect(ctx.set).toHaveBeenCalledWith('snapshotCaptureRevision', pdfRevision.toISOString())
    expect(ctx.set.mock.invocationCallOrder[0]).toBeLessThan(crawl.claimCapture.mock.invocationCallOrder[0])
    expect(crawl.claimCapture).toHaveBeenCalledOnce()
    expect(crawl.claimCapture.mock.invocationCallOrder[0]).toBeLessThan(bucket.put.mock.invocationCallOrder[0])
    expect(repo.completePdfBookmark.mock.invocationCallOrder[0]).toBeLessThan(crawl.createWorkflow.mock.invocationCallOrder[0])
    expect(crawl.createWorkflow).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ captureRevision: publishedRevision.toISOString() }), 3, expect.anything())
  })
  it('does not queue extraction when initial publication fails', async () => {
    const { service, repo } = uploadWire()
    repo.completePdfBookmark.mockRejectedValue(new Error('publication failed'))
    await expect(service.uploadPdf(createMockCtx(), new Request('https://reader.test/upload', { method: 'POST', body: pdfFixture() }))).rejects.toThrow('publication failed')
    expect((service as any).crawlService.createWorkflow).not.toHaveBeenCalled()
    expect((service as any).crawlService.setCaptureStatus).toHaveBeenCalledOnce()
    expect((service as any).crawlService.setCaptureStatus).toHaveBeenCalledWith(expect.anything(), 10, 'failed')
    expect((repo as any).updateBookmarkStatus).not.toHaveBeenCalled()
  })
  it('never sends an uploaded filename or document to public title lookup', async () => {
    const lookup = vi.spyOn(paperTitles, 'publicPaperTitle').mockResolvedValue(undefined)
    try {
      const { service } = uploadWire()
      await service.uploadPdf(
        createMockCtx(),
        new Request('https://reader.test/upload?filename=2406.00845.pdf', {
          method: 'POST',
          body: pdfFixture(['arXiv:2406.00845'])
        })
      )
      expect(lookup).not.toHaveBeenCalled()
    } finally {
      lookup.mockRestore()
    }
  })

  it('rejects invalid bytes before creating a bookmark', async () => {
    const { service, create } = uploadWire()
    await expect(service.uploadPdf(createMockCtx(), new Request('https://example.com/upload', { method: 'POST', body: 'not PDF' }))).rejects.toBeTruthy()
    expect(create).not.toHaveBeenCalled()
  })
  it('retains fixed files and fails only the owned upload on storage failure', async () => {
    const { service, bucket, repo } = uploadWire()
    bucket.put.mockImplementation(async (key: string) => {
      if (!key.endsWith('.pdf')) throw new Error('storage failed')
      return {}
    })
    await expect(service.uploadPdf(createMockCtx(), new Request('https://reader.test/upload', { method: 'POST', body: pdfFixture() }))).rejects.toThrow('storage failed')
    expect(bucket.delete).not.toHaveBeenCalled()
    expect((service as any).crawlService.setCaptureStatus).toHaveBeenCalledWith(expect.anything(), 10, 'failed')
    expect((repo as any).updateBookmarkStatus).not.toHaveBeenCalled()
  })
})
describe('PDF file delivery', () => {
  it('keeps authorized existing PDFs readable after PDF Labs is disabled', async () => {
    const { service, bucket, object, labRepo } = wire()
    labRepo.isEnabled.mockResolvedValue(false)
    Object.assign(service, { getBookmarkReadAccess: vi.fn().mockResolvedValue({ bookmark: { bookmark: { content_key: 'pdf/body/uuid.pdf' } } }) })
    bucket.head.mockResolvedValue(object())
    const response = await service.getPdfResponse(createMockCtx(), 'uuid', new Request('https://example.com'))
    expect(response.status).toBe(200)
    expect(response.headers.get('Content-Type')).toBe('application/pdf')
    expect(response.headers.get('ETag')).toBe('"' + 'a'.repeat(64) + '"')
    expect(response.headers.get('Cache-Control')).toBe('private, no-store')
    expect(bucket.get).toHaveBeenCalledExactlyOnceWith('pdf/body/uuid.pdf')
    expect(bucket.head).not.toHaveBeenCalled()
    expect(labRepo.isEnabled).not.toHaveBeenCalled()
    await response.body?.cancel()
  })
  it('uses read authorization on every request before R2 and rejects unrelated readers', async () => {
    const { service, bucket } = wire()
    Object.assign(service, { getBookmarkReadAccess: vi.fn().mockResolvedValue(null) })
    expect((await service.getPdfResponse(createMockCtx(), 'uuid', new Request('https://example.com', { headers: { Range: 'bytes=0-2' } }))).status).toBe(404)
    expect(bucket.head).not.toHaveBeenCalled()
    expect(bucket.get).not.toHaveBeenCalled()
  })
  it('rechecks access after revocation and does not write legacy data on reads', async () => {
    const { service, bucket, object, repo } = wire()
    const access = vi
      .fn()
      .mockResolvedValueOnce({ bookmark: { bookmark: { content_key: 'pdf/body/uuid.pdf' } } })
      .mockResolvedValueOnce(null)
    Object.assign(service, { getBookmarkReadAccess: access })
    bucket.head.mockResolvedValue(object())
    const first = await service.getPdfResponse(createMockCtx(), 'uuid', new Request('https://example.com', { headers: { Range: 'bytes=-4' } }))
    expect(first.status).toBe(206)
    expect(first.headers.get('Content-Range')).toBe(`bytes ${object().size - 4}-${object().size - 1}/${object().size}`)
    await first.body?.cancel()
    expect((await service.getPdfResponse(createMockCtx(), 'uuid', new Request('https://example.com'))).status).toBe(404)
    expect(access).toHaveBeenCalledTimes(2)
    expect(bucket.head).not.toHaveBeenCalled()
    expect(bucket.get).toHaveBeenCalledExactlyOnceWith('pdf/body/uuid.pdf', { range: { suffix: 4 } })
    expect(bucket.put).not.toHaveBeenCalled()
    expect(repo.completePdfBookmark).not.toHaveBeenCalled()
    expect(repo.updatePdfMetadata).not.toHaveBeenCalled()
  })

  it('streams single ranges and answers HEAD without reading the object body', async () => {
    const { service, bucket, bytes, object } = wire()
    Object.assign(service, { getBookmarkReadAccess: vi.fn().mockResolvedValue({ bookmark: { bookmark: { content_key: 'pdf/body/uuid.pdf' } } }) })
    bucket.head.mockResolvedValue(object())
    const head = await service.getPdfResponse(createMockCtx(), 'uuid', new Request('https://example.com', { method: 'HEAD' }))
    expect(head.status).toBe(200)
    expect(head.headers.get('Content-Length')).toBe(String(bytes.length))
    expect(bucket.get).not.toHaveBeenCalled()
    const range = await service.getPdfResponse(createMockCtx(), 'uuid', new Request('https://example.com', { headers: { Range: 'bytes=0-3' } }))
    expect(range.status).toBe(206)
    expect(bucket.get).toHaveBeenCalledWith('pdf/body/uuid.pdf', { range: { offset: 0, length: 4 } })
    expect(bucket.head).toHaveBeenCalledOnce()
    bucket.get.mockRejectedValueOnce(new Error('The requested range is not satisfiable (10039)'))
    const outside = await service.getPdfResponse(createMockCtx(), 'uuid', new Request('https://example.com', { headers: { Range: 'bytes=999999-' } }))
    expect(outside.status).toBe(416)
    expect(outside.headers.get('Content-Range')).toBe(`bytes */${bytes.length}`)
    expect(bucket.head).toHaveBeenCalledTimes(2)
  })

  it.each([
    ['bytes=2-', { offset: 2 }, 2],
    ['bytes=2-100', { offset: 2, length: 99 }, 2],
    ['bytes=-20', { suffix: 20 }, 0]
  ] as const)('streams the clipped body for %s with a single R2 read', async (value, expected, offset) => {
    const { service, bucket } = wire()
    Object.assign(service, { getBookmarkReadAccess: vi.fn().mockResolvedValue({ bookmark: { bookmark: { content_key: 'pdf/body/uuid.pdf' } } }) })
    bucket.get.mockResolvedValue({ size: 10, body: new Response('0123456789'.slice(offset)).body })
    const result = await service.getPdfResponse(createMockCtx(), 'uuid', new Request('https://example.com', { headers: { Range: value } }))
    expect(result.status).toBe(206)
    expect(result.headers.get('Content-Length')).toBe(String(10 - offset))
    expect(result.headers.get('Content-Range')).toBe(`bytes ${offset}-9/10`)
    expect(await result.text()).toBe('0123456789'.slice(offset))
    expect(bucket.get).toHaveBeenCalledExactlyOnceWith('pdf/body/uuid.pdf', { range: expected })
    expect(bucket.head).not.toHaveBeenCalled()
  })

  it.each(['bytes=0-2,4-6', 'bytes=-0', 'bytes=3-1', 'bytes=-', 'other=0-9'])('never turns %s into a full object read', async value => {
    const { service, bucket } = wire()
    Object.assign(service, { getBookmarkReadAccess: vi.fn().mockResolvedValue({ bookmark: { bookmark: { content_key: 'pdf/body/uuid.pdf' } } }) })
    bucket.head.mockResolvedValue({ size: 10 })
    const result = await service.getPdfResponse(createMockCtx(), 'uuid', new Request('https://example.com', { headers: { Range: value } }))
    expect(result.status).toBe(416)
    expect(result.headers.get('Content-Range')).toBe('bytes */10')
    expect(bucket.get).not.toHaveBeenCalled()
  })

  it('streams the valid prefix when storage rejects the original end past EOF', async () => {
    const { service, bucket } = wire()
    Object.assign(service, { getBookmarkReadAccess: vi.fn().mockResolvedValue({ bookmark: { bookmark: { content_key: 'pdf/body/uuid.pdf' } } }) })
    bucket.head.mockResolvedValue({ size: 10 })
    bucket.get.mockRejectedValueOnce(new Error('range error (10039)')).mockResolvedValueOnce({ size: 10, body: new Response('89').body })
    const result = await service.getPdfResponse(createMockCtx(), 'uuid', new Request('https://example.com', { headers: { Range: 'bytes=8-99' } }))
    expect(result.status).toBe(206)
    expect(await result.text()).toBe('89')
    expect(bucket.get).toHaveBeenLastCalledWith('pdf/body/uuid.pdf', { range: { offset: 8, length: 2 } })
  })

  it('preserves missing objects and propagates unrelated R2 failures', async () => {
    const { service, bucket } = wire()
    Object.assign(service, { getBookmarkReadAccess: vi.fn().mockResolvedValue({ bookmark: { bookmark: { content_key: 'pdf/body/uuid.pdf' } } }) })
    const request = new Request('https://example.com', { headers: { Range: 'bytes=0-3' } })
    bucket.get.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('storage unavailable'))
    expect((await service.getPdfResponse(createMockCtx(), 'uuid', request)).status).toBe(404)
    await expect(service.getPdfResponse(createMockCtx(), 'uuid', request)).rejects.toThrow('storage unavailable')
    expect(bucket.head).not.toHaveBeenCalled()
  })
})

describe('PDF layout and upload title preservation', () => {
  it('exposes dimensions only when explicitly requested and accepts older state', async () => {
    const { service, bucket, object } = wire()
    bucket.head.mockResolvedValue(object())
    const state = {
      text_status: 'ready',
      pages: 2,
      page_sizes: [
        [320, 200, 0],
        [200, 320, 90]
      ]
    }
    bucket.get.mockResolvedValue({ json: async () => state })
    const key = 'pdf/body/uuid.pdf'
    expect(await service.getPdfDescriptor(key, 'uuid')).not.toHaveProperty('page_sizes')
    expect(await service.getPdfDescriptor(key, 'uuid', true)).toMatchObject({ page_sizes: state.page_sizes })
    bucket.get.mockResolvedValue({ json: async () => ({ ...state, page_sizes: [state.page_sizes[0]] }) })
    expect(await service.getPdfDescriptor(key, 'uuid', true)).toMatchObject({ page_sizes: [state.page_sizes[0]] })
    bucket.get.mockResolvedValue({ json: async () => ({ text_status: 'ready', pages: 2 }) })
    expect(await service.getPdfDescriptor(key, 'uuid', true)).not.toHaveProperty('page_sizes')
    expect(bucket.put).not.toHaveBeenCalled()
    expect(bucket.delete).not.toHaveBeenCalled()
  })

  it('preserves an accepted upload title when background extraction has weaker evidence', async () => {
    const { service, repo } = wire()
    const bytes = pdfFixture(['Ordinary body text'], [], 'Untitled')
    await service['persistPdf'](createMockCtx(), 10, 'uuid', bytes, 'upload.pdf', 'upload', true, {
      existingKey: 'pdf/body/uuid.pdf',
      acceptedTitle: 'A previously accepted title'
    })
    expect(repo.completePdfBookmark).toHaveBeenCalledWith(10, expect.objectContaining({ title: 'A previously accepted title' }), expect.anything(), expect.anything())
  })
})
