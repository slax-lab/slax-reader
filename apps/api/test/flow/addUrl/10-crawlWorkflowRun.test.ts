/**
 * /add_url Layer 10: CrawlWorkflow.run() 控制流测试
 * 直接测试 CrawlWorkflow 的 step 编排、状态转换、错误处理
 */
import { describe, test, expect, vi, beforeEach } from 'vitest'

vi.mock('cloudflare:workers', () => ({
  WorkflowEntrypoint: class {},
  WorkflowEvent: class {},
  WorkflowStep: class {}
}))
vi.mock('cloudflare:workflows', () => ({
  NonRetryableError: class NonRetryableError extends Error {
    constructor(msg: string) {
      super(msg)
      this.name = 'NonRetryableError'
    }
  }
}))

// ---- Mock DI ----
const mockResolveMap = new Map<any, any>()

vi.mock('@/decorators/di', () => ({
  container: {
    clone: vi.fn(() => ({
      resolve: vi.fn((cls: any) => mockResolveMap.get(cls))
    }))
  },
  injectable: () => (target: any) => target,
  singleton: () => (target: any) => target,
  inject: () => () => undefined
}))
vi.mock('@/di/generated/core/dependency', () => ({
  initializeCore: vi.fn(),
  initializeInfrastructure: vi.fn()
}))
vi.mock('@/utils/context', () => ({
  ContextManager: vi.fn().mockImplementation((_ctx: any, env: any) => {
    let userId = 0
    const values = new Map<string, unknown>()
    return {
      setUserInfo: vi.fn((id: number) => {
        userId = id
      }),
      getUserId: () => userId,
      setHashIds: vi.fn(),
      set: vi.fn((key: string, value: unknown) => values.set(key, value)),
      get: vi.fn((key: string) => values.get(key)),
      env,
      execution: { waitUntil: vi.fn((p: Promise<any>) => p.catch(() => {})) }
    }
  })
}))
vi.mock('@/utils/hashids', () => ({
  Hashid: vi.fn().mockImplementation(() => ({ encodeId: vi.fn((id: number) => id * 100) }))
}))

import { CrawlWorkflow } from '@/entry/core/workflows/crawlWorkflow'
import { ImportParseWorkflow } from '@/entry/core/workflows/importParseWorkflow'
import { CrawlService, type TwitterFetched } from '@/domain/crawl'
import { BookmarkForkRepo } from '@/infra/repository/dbBookmarkFork'
import { BookmarkRepo } from '@/infra/repository/dbBookmark'
import { BookmarkService } from '@/domain/bookmark'
import { BookmarkForkService } from '@/domain/bookmarkFork'
import { LabService } from '@/domain/lab'
import { UrlParserHandler } from '@/domain/orchestrator/urlParser'
import { TelegramBotService } from '@/domain/telegram'
import { ImportService } from '@/domain/import'
import { MultiLangError } from '@/utils/multiLangError'
import { ErrorName } from '@/const/err'
import { YoutubeArticleService } from '@/domain/youtubeArticle'
import { PodcastService } from '@/domain/podcast'
import { SlaxAlertBotClient } from '@/infra/external/slaxAlertBot'
import { OpenAIModerationClient, ModerationResult } from '@/infra/external/openaiModeration'
import { fetchZhihuByUrl, ZhihuCaptureUnavailableError } from '@/infra/external/zhihu'
import {
  createMockMediaSnapshots,
  createMockEnv,
  createMockCrawlService,
  createMockBookmarkService,
  createMockUrlParserHandler,
  createMockTelegramBotService,
  createMockImportService,
  createMockStep,
  createMockWorkflowEvent,
  STANDARD_CRAWL_RESULT
} from '@test/helpers/mockFactory'

function wireWorkflow(labsEnabled = true) {
  const cs = { ...createMockCrawlService(), savePublisherHtml: vi.fn(), fetchYoutubeData: vi.fn(), parseAndSaveYoutube: vi.fn() }
  const bs = createMockBookmarkService()
  Object.assign(cs, {
    setCaptureStatus: vi.fn(async (_ctx, id, status) => {
      await bs.updateBookmarkStatus(id, status)
      return true
    })
  })
  const uph = createMockUrlParserHandler()
  const tg = createMockTelegramBotService()
  const imp = createMockImportService()
  const labRepo = { isEnabled: vi.fn().mockResolvedValue(labsEnabled) }
  const labs = new (LabService as any)(labRepo) as LabService

  mockResolveMap.clear()
  mockResolveMap.set(CrawlService, cs)
  mockResolveMap.set(BookmarkService, bs)
  mockResolveMap.set(LabService, labs)
  mockResolveMap.set(UrlParserHandler, uph)
  mockResolveMap.set(TelegramBotService, tg)
  mockResolveMap.set(ImportService, imp)

  const env = createMockEnv()
  const wf = new (CrawlWorkflow as any)()
  wf.ctx = {}
  wf.env = env

  return { wf, cs, bs, uph, tg, imp, env, labRepo }
}

// ---- Helper: run workflow ----
async function runWorkflow(wf: any, eventOverrides: Record<string, unknown> = {}, step?: any) {
  const event = createMockWorkflowEvent(eventOverrides)
  const mockStep = step ?? createMockStep()
  return wf.run(event, mockStep)
}

describe('CrawlWorkflow regular origins that are missing', () => {
  const url = 'https://example.com/missing'
  const html = '<html><head><title>Example Domain</title></head><body><article><p>A readable-looking body returned for a missing source.</p></article></body></html>'
  const primary = (statusCode: number, content = html) => Response.json({ url, statusCode, httpResponseBody: Buffer.from(content).toString('base64url'), browserHtml: content })
  const fallback = (httpCode: number) => Response.json({ status: 'SUCCESS', httpCode, result: html })

  test.each([
    ['primary', 404],
    ['fallback', 410],
    ['browser retry', 404]
  ] as const)('fails the owned capture before publishing an origin error from %s (%d)', async (provider, status) => {
    const { wf, cs, bs, uph } = wireWorkflow()
    const snapshots = createMockMediaSnapshots()
    const service: CrawlService = Object.assign(Object.create(CrawlService.prototype), { snapshots })
    cs.fetchRegular.mockImplementation(service.fetchRegular.bind(service))
    cs.parseAndSaveContent.mockImplementation(service.parseAndSaveContent.bind(service))
    const fetch = vi.spyOn(globalThis, 'fetch')
    if (provider === 'primary') fetch.mockResolvedValueOnce(primary(status)).mockResolvedValueOnce(fallback(200))
    if (provider === 'fallback') fetch.mockResolvedValueOnce(new Response(null, { status: 404 })).mockResolvedValueOnce(fallback(status))
    if (provider === 'browser retry') fetch.mockResolvedValueOnce(primary(200, '<html><body><p>Please enable JS.</p></body></html>')).mockResolvedValueOnce(primary(status))
    try {
      await expect(runWorkflow(wf, { url })).rejects.toMatchObject({ name: 'NonRetryableError' })
      expect(fetch).toHaveBeenCalledTimes(provider === 'primary' ? 1 : 2)
      expect(cs.setCaptureStatus).toHaveBeenCalledWith(expect.anything(), 42, 'failed')
      expect(bs.updateBookmarkStatus).toHaveBeenCalledWith(42, 'failed')
      expect(snapshots.capture).not.toHaveBeenCalled()
      expect(uph.processContentPostProcessing).not.toHaveBeenCalled()
      expect(cs.pushBookmarkFailureAlert).not.toHaveBeenCalled()
    } finally {
      fetch.mockRestore()
    }
  })

  test.each([200, 403])('keeps readable fallback content (%d) after a provider API 404', async status => {
    const { wf, cs } = wireWorkflow()
    const snapshots = createMockMediaSnapshots()
    const service: CrawlService = Object.assign(Object.create(CrawlService.prototype), { snapshots })
    cs.fetchRegular.mockImplementation(service.fetchRegular.bind(service))
    cs.parseAndSaveContent.mockImplementation(service.parseAndSaveContent.bind(service))
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(null, { status: 404 })).mockResolvedValueOnce(fallback(status))
    try {
      await runWorkflow(wf, { url })
      expect(snapshots.capture).toHaveBeenCalledOnce()
      expect(cs.setCaptureStatus).not.toHaveBeenCalled()
    } finally {
      fetch.mockRestore()
    }
  })
})

describe('CrawlWorkflow acquisition Labs gates', () => {
  const youtube = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'

  test.each([
    { url: youtube, cached: false },
    { url: youtube, cached: true },
    { url: 'https://youtu.be/dQw4w9WgXcQ', cached: false },
    { url: 'https://youtu.be/dQw4w9WgXcQ', cached: true }
  ])('rejects disabled YouTube acquisition before cache reuse or provider fetch: %o', async ({ url, cached }) => {
    const { wf, cs, bs, uph, labRepo } = wireWorkflow(false)
    if (cached) bs.getBookmarkTitleAndTextContentTry.mockResolvedValue({ ...STANDARD_CRAWL_RESULT, privateUser: 0 })

    await expect(runWorkflow(wf, { url, userId: 7 })).rejects.toMatchObject({ name: 'NonRetryableError', message: expect.stringContaining('url_lab_disabled:') })

    expect(labRepo.isEnabled).toHaveBeenCalledWith(7, 'youtube')
    expect(bs.updateBookmarkStatus).toHaveBeenCalledWith(42, 'failed')
    expect(bs.getBookmarkTitleAndTextContentTry).not.toHaveBeenCalled()
    expect(bs.capturePdf).not.toHaveBeenCalled()
    expect(cs.resolveShortLink).not.toHaveBeenCalled()
    expect(cs.fetchYoutubeData).not.toHaveBeenCalled()
    expect(cs.pushBookmarkFailureAlert).not.toHaveBeenCalled()
    expect(uph.processContentPostProcessing).not.toHaveBeenCalled()
  })

  test('rejects a regular short link resolved to YouTube before provider fetch', async () => {
    const { wf, cs, bs, labRepo } = wireWorkflow(false)
    cs.resolveShortLink.mockResolvedValue(youtube)

    await expect(runWorkflow(wf, { url: 'https://bit.ly/video' })).rejects.toMatchObject({ name: 'NonRetryableError', message: expect.stringContaining('url_lab_disabled:') })

    expect(labRepo.isEnabled).toHaveBeenCalledWith(1, 'youtube')
    expect(cs.fetchYoutubeData).not.toHaveBeenCalled()
    expect(cs.fetchRegular).not.toHaveBeenCalled()
    expect(bs.updateBookmarkStatus).toHaveBeenCalledWith(42, 'failed')
    expect(cs.pushBookmarkFailureAlert).not.toHaveBeenCalled()
  })

  test.each([youtube, 'https://bit.ly/video'])('allows enabled YouTube acquisition from %s', async url => {
    const { wf, cs, uph, labRepo } = wireWorkflow(true)
    cs.resolveShortLink.mockResolvedValue(youtube)
    cs.fetchYoutubeData.mockResolvedValue({ title: 'Video' })
    cs.parseAndSaveYoutube.mockResolvedValue(STANDARD_CRAWL_RESULT)

    await runWorkflow(wf, { url, userId: 7 })

    expect(labRepo.isEnabled).toHaveBeenCalledWith(7, 'youtube')
    expect(cs.fetchYoutubeData).toHaveBeenCalledWith(expect.anything(), youtube)
    expect(cs.parseAndSaveYoutube).toHaveBeenCalled()
    expect(uph.processContentPostProcessing).toHaveBeenCalled()
  })

  test('keeps ungated articles independent of Labs availability', async () => {
    const { wf, cs, labRepo } = wireWorkflow(false)
    labRepo.isEnabled.mockRejectedValue(new Error('Labs unavailable'))
    cs.fetchRegular.mockResolvedValue({ content: '<p>Article</p>', url: 'https://example.com/article', title: 'Article' })
    cs.parseAndSaveContent.mockResolvedValue(STANDARD_CRAWL_RESULT)

    await runWorkflow(wf)

    expect(labRepo.isEnabled).not.toHaveBeenCalled()
    expect(cs.fetchRegular).toHaveBeenCalled()
  })

  test('preserves retriable Labs service failures on gated acquisitions', async () => {
    const { wf, cs, bs, labRepo } = wireWorkflow()
    labRepo.isEnabled.mockRejectedValue(new Error('Labs unavailable'))

    await expect(runWorkflow(wf, { url: youtube })).rejects.toMatchObject({ name: 'Error', message: 'Labs unavailable' })

    expect(bs.updateBookmarkStatus).toHaveBeenCalledWith(42, 'failed')
    expect(cs.fetchYoutubeData).not.toHaveBeenCalled()
    expect(cs.pushBookmarkFailureAlert).toHaveBeenCalledWith(1, 'workflow_fetch.exhausted', expect.anything())
  })

  test('records import failure when a disabled YouTube acquisition is dispatched', async () => {
    const { wf, bs, imp } = wireWorkflow(false)

    await expect(runWorkflow(wf, { url: youtube, importTaskId: 55 })).rejects.toMatchObject({ name: 'NonRetryableError' })

    expect(bs.updateBookmarkImportRelationStatus).toHaveBeenCalledWith(1, 42, 55, 2)
    expect(imp.incrImportTask).toHaveBeenCalledWith(expect.anything(), 1, 55, 0, 1)
  })
})

describe('CrawlWorkflow fetch step 状态转换', () => {
  test('PDF capture reuses text AI processing without invoking HTML parsing', async () => {
    const { wf, cs, bs, uph } = wireWorkflow()
    bs.capturePdf.mockResolvedValue(true)
    bs.getBookmarkById.mockResolvedValue({ title: 'PDF', content_key: 'pdf/body/pdf.pdf', content_md_key: 'text/pdf/pdf.txt' })
    bs.getBookmarkContent.mockResolvedValue('## Page 1\n\nA PDF passage suitable for AI analysis.')
    await runWorkflow(wf)
    expect(bs.capturePdf).toHaveBeenCalled()
    expect(cs.fetchRegular).not.toHaveBeenCalled()
    expect(cs.parseAndSaveContent).not.toHaveBeenCalled()
    expect(uph.processContentPostProcessing).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ title: 'PDF', textContent: expect.stringContaining('Page 1') })
    )
  })
  test('PDF scans finish capture without dispatching empty text to post-processing AI', async () => {
    const { wf, cs, bs, uph } = wireWorkflow()
    bs.capturePdf.mockResolvedValue(true)
    bs.getBookmarkById.mockResolvedValue({ title: 'Scan', content_key: 'pdf/body/scan.pdf', content_md_key: '' })
    await runWorkflow(wf)
    expect(cs.parseAndSaveContent).not.toHaveBeenCalled()
    expect(uph.processContentPostProcessing).not.toHaveBeenCalled()
  })
  test('fetch 开始 → 设置 status=parseing', async () => {
    const { wf, cs, bs } = wireWorkflow()
    cs.fetchRegular.mockResolvedValue({ content: '<p>hi</p>', url: 'https://example.com/article', title: 'T' })
    cs.parseAndSaveContent.mockResolvedValue(STANDARD_CRAWL_RESULT)

    await runWorkflow(wf)

    expect(cs.claimCapture).toHaveBeenCalledWith(expect.anything(), 42)
  })

  test('regular URL 成功 → fetchRegular + parseAndSaveContent + post-processing', async () => {
    const { wf, cs, bs, uph } = wireWorkflow()
    cs.fetchRegular.mockResolvedValue({ content: '<p>hi</p>', url: 'https://example.com/article', title: 'T' })
    cs.parseAndSaveContent.mockResolvedValue(STANDARD_CRAWL_RESULT)

    await runWorkflow(wf)

    expect(cs.fetchRegular).toHaveBeenCalled()
    expect(cs.parseAndSaveContent).toHaveBeenCalled()
    expect(uph.processContentPostProcessing).toHaveBeenCalled()
    expect(cs.sendAddBookmarkStepEvent).toHaveBeenCalledWith(1, 42, 'example.com', 'complete', 'success')
  })

  test.each([undefined, '<p>inline</p>'])('carries the trial decision into regular parsing (inline: %s)', async inlineContent => {
    const { wf, cs } = wireWorkflow()
    cs.fetchRegular.mockResolvedValue({ content: '<p>remote</p>', url: 'https://example.com/article', title: 'T' })
    cs.parseAndSaveContent.mockResolvedValue(STANDARD_CRAWL_RESULT)
    await runWorkflow(wf, { inlineContent, useWebxtract: true })
    expect(cs.parseAndSaveContent.mock.calls[0][0].get('useWebxtract')).toBe(true)
  })

  test.each(['<html><body></body></html>', '   '])('empty trial input %j fails before publication without retrying the fetch step', async inlineContent => {
    const { wf, cs, bs, uph } = wireWorkflow()
    const snapshots = createMockMediaSnapshots()
    const service: CrawlService = Object.assign(Object.create(CrawlService.prototype), { snapshots })
    cs.parseAndSaveContent.mockImplementation(service.parseAndSaveContent.bind(service))
    await expect(runWorkflow(wf, { inlineContent, useWebxtract: true })).rejects.toMatchObject({
      name: 'NonRetryableError', message: expect.stringContaining('Webxtract')
    })
    expect(bs.updateBookmarkStatus).toHaveBeenCalledWith(42, 'failed')
    expect(snapshots.capture).not.toHaveBeenCalled()
    expect(uph.processContentPostProcessing).not.toHaveBeenCalled()
  })

  test('a Reuters access notice marks the capture failed before post-processing', async () => {
    const { wf, cs, bs, uph, env } = wireWorkflow()
    const url = 'https://www.reuters.com/world/china/china-ai-bubble-has-already-burst-2026-10-26/'
    const content = '<html><head><title>reuters.com</title></head><body><p>Please enable JS and disable any ad blocker</p></body></html>'
    cs.fetchRegular.mockResolvedValue({ url, title: '', content })
    const service: CrawlService = Object.create(CrawlService.prototype)
    cs.parseAndSaveContent.mockImplementation(service.parseAndSaveContent.bind(service))

    await expect(runWorkflow(wf, { url })).rejects.toThrow('Reuters returned an access notice')
    expect(bs.updateBookmarkStatus).toHaveBeenCalledWith(42, 'failed')
    expect(uph.processContentPostProcessing).not.toHaveBeenCalled()
    expect(env.CONTENT_VALIDATION_WORKFLOW.create).not.toHaveBeenCalled()
  })
})

describe('short JavaScript notice browser recovery', () => {
  const url = 'https://reader.example.org/story?source=private'
  const shell = '<html><head><title>Story</title></head><body><article><p>Please enable JS.</p></article></body></html>'
  const body = 'The rendered article is ready to read.'
  const article = `<html><head><title>Story</title></head><body><article><p>${body}</p></article></body></html>`

  test('browser recovery keeps trial extraction unscored', async () => {
    const { wf, cs, env } = wireWorkflow()
    const snapshots = createMockMediaSnapshots()
    const service: CrawlService = Object.assign(Object.create(CrawlService.prototype), { snapshots })
    cs.parseAndSaveContent.mockImplementation(service.parseAndSaveContent.bind(service))
    cs.fetchRegular.mockResolvedValueOnce({ url, content: shell }).mockResolvedValueOnce({ url, content: article })
    await runWorkflow(wf, { url, useWebxtract: true })
    expect(cs.fetchRegular).toHaveBeenCalledTimes(2)
    expect(snapshots.capture).toHaveBeenCalledOnce()
    expect(snapshots.capture.mock.calls[0][2].text).toContain(body)
    expect(env.CONTENT_VALIDATION_WORKFLOW.create.mock.calls[0][0].params).not.toHaveProperty('qualityReview')
  })

  test('a fallback target error with a matching notice fails without another browser request', async () => {
    const { wf, cs, bs } = wireWorkflow()
    const service: CrawlService = Object.create(CrawlService.prototype)
    cs.fetchRegular.mockResolvedValue({ url, content: shell, targetErrorStatus: 403 })
    cs.parseAndSaveContent.mockImplementation(service.parseAndSaveContent.bind(service))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      await expect(runWorkflow(wf, { url })).rejects.toThrow('Page requires JavaScript')
      expect(cs.fetchRegular).toHaveBeenCalledOnce()
      expect(bs.updateBookmarkStatus).toHaveBeenCalledWith(42, 'failed')
      expect(warn).toHaveBeenCalledWith(expect.objectContaining({ event: 'capture_js_notice', outcome: 'source_error', targetStatus: 403 }))
    } finally {
      warn.mockRestore()
    }
  })

  test('logs an unavailable browser when the Reuters raw fallback supplies the notice', async () => {
    const { wf, cs } = wireWorkflow()
    const target = 'https://www.reuters.com/world/article/'
    const service: CrawlService = Object.create(CrawlService.prototype)
    cs.fetchRegular.mockImplementation(service.fetchRegular.bind(service))
    cs.parseAndSaveContent.mockImplementation(service.parseAndSaveContent.bind(service))
    const provider = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ status: 'SUCCESS', httpCode: 200, result: shell }))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      await expect(runWorkflow(wf, { url: target })).rejects.toThrow('Page requires JavaScript')
      expect(provider.mock.calls.map(([, init]) => JSON.parse(String(init?.body)))).toEqual([
        { url: target, browserHtml: true, javascript: true },
        { url: target, module: 'HtmlRequestScraper' }
      ])
      expect(warn).toHaveBeenCalledWith(expect.objectContaining({ event: 'capture_js_notice', outcome: 'browser_unavailable' }))
    } finally {
      provider.mockRestore()
      warn.mockRestore()
    }
  })

  test.each(['recovered', 'still_notice', 'retry_failed', 'already_rendered'])('records %s and bounds the number of requests and writes', async outcome => {
    const { wf, cs, bs, uph } = wireWorkflow()
    const target = outcome === 'already_rendered' ? 'https://www.infoq.cn/story' : url
    const snapshots = createMockMediaSnapshots()
    const service: CrawlService = Object.assign(Object.create(CrawlService.prototype), { snapshots })
    cs.fetchRegular.mockImplementation(service.fetchRegular.bind(service))
    cs.parseAndSaveContent.mockImplementation(service.parseAndSaveContent.bind(service))
    const provider = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      Response.json({
        url: target,
        statusCode: 200,
        httpResponseBody: Buffer.from(shell).toString('base64url'),
        browserHtml: shell
      })
    )
    provider.mockResolvedValueOnce(
      outcome === 'retry_failed' ? new Response(null, { status: 503 }) : Response.json({ url: target, statusCode: 200, browserHtml: outcome === 'recovered' ? article : shell })
    )
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const step = createMockStep()
      const run = runWorkflow(wf, { url: target }, step)
      if (outcome === 'recovered') {
        await run
        expect(snapshots.capture).toHaveBeenCalledOnce()
        expect(snapshots.capture.mock.calls[0][2].text).toContain(body)
        expect(uph.processContentPostProcessing).toHaveBeenCalledOnce()
        const acquisitionEvents = cs.sendAddBookmarkStepEvent.mock.calls.filter(call => ['zyte_fetching', 'parsing'].includes(call[3]))
        expect(acquisitionEvents.map(call => call.slice(3, 5))).toEqual([
          ['zyte_fetching', 'success'],
          ['zyte_fetching', 'success'],
          ['parsing', 'success']
        ])
      } else {
        await expect(run).rejects.toThrow()
        expect(snapshots.capture).not.toHaveBeenCalled()
        expect(bs.updateBookmarkStatus).toHaveBeenCalledWith(42, 'failed')
        expect(uph.processContentPostProcessing).not.toHaveBeenCalled()
      }
      const events = [...info.mock.calls, ...warn.mock.calls].map(([event]) => event).filter(event => event?.event === 'capture_js_notice')
      expect(events.map(event => event.outcome)).toEqual(outcome === 'already_rendered' ? [outcome] : ['retry_started', outcome])
      expect(events[0]).toMatchObject({ hostname: new URL(target).hostname, textLength: 17 })
      if (outcome === 'still_notice') {
        expect(events.at(-1)).toMatchObject({ noticeTextLength: 17 })
        expect(events.at(-1)).not.toHaveProperty('renderedTextLength')
      }
      expect(JSON.stringify(events)).not.toMatch(/private|Please enable JS/)
      const requests = provider.mock.calls.map(([, init]) => JSON.parse(String(init?.body)))
      expect(requests.map(request => request.browserHtml ?? false)).toEqual(outcome === 'already_rendered' ? [true] : [false, true])
      expect(requests.at(-1)).toEqual({ url: target, browserHtml: true, javascript: true, ...(outcome !== 'already_rendered' && { includeIframes: true }) })
      const checkpoint = step.do.mock.calls.find(([name]) => name === 'retry-js-notice-in-browser')
      if (outcome === 'already_rendered') expect(checkpoint).toBeUndefined()
      else expect(checkpoint?.[1]).toMatchObject({ retries: { limit: 0 } })
    } finally {
      provider.mockRestore()
      info.mockRestore()
      warn.mockRestore()
    }
  })
})

describe('primary document frame recovery', () => {
  const url = 'https://example.org/a/document'
  const notice =
    '<html><body><noscript><iframe src="/metrics"></iframe></noscript><div id="root"></div><iframe hidden src="/pixel"></iframe><iframe src="/ads"></iframe><noscript><p>Essay: this shared artifact needs JavaScript to show.</p></noscript></body></html>'
  const noticeWithChrome =
    '<html><body><header>Viewer navigation</header><div id="root"></div><footer>Shared document</footer><noscript>Read about JavaScript.</noscript><noscript>This shared artifact needs JavaScript to show.</noscript></body></html>'
  const viewer = (body = '', preamble = '<header>Read-only</header>') =>
    `<html><head><title>Essay</title></head><body>${preamble}<main><iframe src="https://doc.example.org/editor" title="Essay">${body}</iframe></main></body></html>`
  const article =
    '<article><p>Opening passage about an article that is loaded into a document viewer.</p><p>Closing passage with the rest of the story, available without the parent viewer.</p></article>'

  test.each(['notice', 'notice with chrome', 'frame', 'unresolved', 'inline', 'already rendered', 'target error'])(
    'uses at most one parent render and publishes only readable content: %s',
    async scenario => {
      const { wf, cs, bs } = wireWorkflow()
      const snapshots = createMockMediaSnapshots()
      const service: CrawlService = Object.assign(Object.create(CrawlService.prototype), { snapshots })
      cs.fetchRegular.mockImplementation(service.fetchRegular.bind(service))
      cs.parseAndSaveContent.mockImplementation(service.parseAndSaveContent.bind(service))
      const target = scenario === 'already rendered' ? 'https://www.infoq.cn/story' : url
      const raw = scenario === 'notice' ? notice : scenario === 'notice with chrome' ? noticeWithChrome : viewer('', scenario === 'frame' ? '<noscript>Read about JavaScript.</noscript>' : undefined)
      const inlineContent =
        scenario === 'inline'
          ? viewer('', '<noscript>Essay: this shared artifact needs JavaScript to show.</noscript>').replace('<iframe ', '<iframe data-slax-frame-html="" ')
          : undefined
      const fetch = vi.spyOn(globalThis, 'fetch')
      if (scenario === 'target error') {
        fetch.mockResolvedValueOnce(new Response(null, { status: 503 })).mockResolvedValueOnce(Response.json({ status: 'SUCCESS', httpCode: 403, result: raw }))
      } else {
        fetch.mockResolvedValueOnce(Response.json({ url: target, statusCode: 200, httpResponseBody: Buffer.from(raw).toString('base64url'), browserHtml: raw }))
        fetch.mockResolvedValueOnce(Response.json({ url: target, statusCode: 200, browserHtml: viewer(scenario === 'unresolved' ? `<iframe src="${url}"></iframe>` : article) }))
      }
      try {
        const run = runWorkflow(wf, { url: target, inlineContent })
        if (scenario === 'notice' || scenario === 'notice with chrome' || scenario === 'frame') {
          await run
          expect(snapshots.capture).toHaveBeenCalledOnce()
          const { text, html } = snapshots.capture.mock.calls[0][2]
          expect(text).toContain('Closing passage')
          expect(html).toContain('Opening passage')
          expect(html).not.toContain('<iframe')
        } else {
          if (scenario === 'unresolved') await expect(run).rejects.toThrow('Missing primary frame article')
          else await expect(run).rejects.toMatchObject({ name: 'NonRetryableError' })
          expect(bs.updateBookmarkStatus).toHaveBeenCalledWith(42, 'failed')
          expect(snapshots.capture).not.toHaveBeenCalled()
        }
        const requests = fetch.mock.calls.map(([, init]) => JSON.parse(String(init?.body)))
        expect(requests).toHaveLength(scenario === 'inline' ? 0 : scenario === 'already rendered' ? 1 : 2)
        expect(requests.every(request => request.url === target)).toBe(true)
        const recovery = requests.filter(request => request.includeIframes)
        expect(recovery).toHaveLength(['inline', 'already rendered', 'target error'].includes(scenario) ? 0 : 1)
      } finally {
        fetch.mockRestore()
      }
    }
  )

  test.each(['This viewer is rendered with JavaScript.', `Please enable JavaScript to view. ${'Viewer information. '.repeat(7)}`])(
    'fails a bare shell without an eligible browser recovery notice: %s',
    async noticeText => {
      const { wf, cs, bs } = wireWorkflow()
      const snapshots = createMockMediaSnapshots()
      const service: CrawlService = Object.assign(Object.create(CrawlService.prototype), { snapshots })
      cs.fetchRegular.mockImplementation(service.fetchRegular.bind(service))
      cs.parseAndSaveContent.mockImplementation(service.parseAndSaveContent.bind(service))
      const raw = `<html><body><div id="root"></div><noscript>${noticeText}</noscript></body></html>`
      const provider = vi.spyOn(globalThis, 'fetch')
        .mockRejectedValue(new Error('Unexpected provider request'))
        .mockResolvedValueOnce(Response.json({ url, statusCode: 200, httpResponseBody: Buffer.from(raw).toString('base64url') }))
      try {
        await expect(runWorkflow(wf, { url })).rejects.toMatchObject({ name: 'NonRetryableError' })
        expect(bs.updateBookmarkStatus).toHaveBeenCalledWith(42, 'failed')
        expect(cs.sendAddBookmarkStepEvent).toHaveBeenCalledWith(expect.anything(), 42, 'example.org', 'parsing', 'failed', expect.any(String), expect.anything())
        expect(snapshots.capture).not.toHaveBeenCalled()
        expect(provider).toHaveBeenCalledOnce()
      } finally {
        provider.mockRestore()
      }
    }
  )
})

describe('Toutiao workflow', () => {
  const canonicalUrl = 'https://www.toutiao.com/article/7694114872820384290/'
  test('resolves a share and saves within the fetch step before normal validation and post-processing', async () => {
    const { wf, cs, uph, env } = wireWorkflow()
    cs.resolveShortLink.mockResolvedValue(canonicalUrl)
    const article = { canonicalUrl, html: '<p>Complete body</p>' }
    cs.fetchToutiaoData.mockResolvedValue(article)
    cs.parseAndSaveToutiao.mockResolvedValue({ ...STANDARD_CRAWL_RESULT, contentKey: 'html/body/toutiao.html' })
    const step = createMockStep()
    await runWorkflow(wf, { url: 'https://m.toutiao.com/is/CI_XBMsL7IU/' }, step)
    expect(cs.fetchToutiaoData).toHaveBeenCalledWith(expect.anything(), canonicalUrl)
    expect(cs.parseAndSaveToutiao).toHaveBeenCalledWith(expect.anything(), article, 42, expect.any(String))
    expect(step.do.mock.calls.some(call => call[0] === 'parse')).toBe(false)
    expect(env.CONTENT_VALIDATION_WORKFLOW.create).toHaveBeenCalledOnce()
    expect(uph.processContentPostProcessing).toHaveBeenCalled()
    expect(cs.fetchRegular).not.toHaveBeenCalled()
  })

  test.each(['resolution', 'provider'])('%s failure marks the bookmark failed without generic fallback', async failure => {
    const { wf, cs, bs, uph } = wireWorkflow()
    if (failure === 'resolution') cs.resolveShortLink.mockRejectedValue(new Error('Toutiao share link expired'))
    else cs.fetchToutiaoData.mockRejectedValue(new Error('Toutiao article has been deleted'))
    await expect(runWorkflow(wf, { url: canonicalUrl })).rejects.toThrow('Toutiao')
    expect(bs.updateBookmarkStatus).toHaveBeenCalledWith(42, 'failed')
    expect(cs.fetchRegular).not.toHaveBeenCalled()
    expect(cs.parseAndSaveToutiao).not.toHaveBeenCalled()
    expect(uph.processContentPostProcessing).not.toHaveBeenCalled()
  })

  test('short body still follows normal article soft-404 checks', async () => {
    const { wf, cs } = wireWorkflow()
    cs.fetchToutiaoData.mockResolvedValue({ canonicalUrl })
    cs.parseAndSaveToutiao.mockResolvedValue({ ...STANDARD_CRAWL_RESULT, textContent: 'tiny' })
    await runWorkflow(wf, { url: canonicalUrl })
    expect(cs.sendAddBookmarkStepEvent).toHaveBeenCalledWith(1, 42, 'www.toutiao.com', 'parsing', 'failed', 'soft_404:len=4', expect.anything())
  })
})

describe('CrawlWorkflow 缓存命中 (shortCircuit)', () => {
  test('real cached release and moderation preserve post-processing and import completion', async () => {
    const { wf, cs, bs, uph, imp } = wireWorkflow()
    const captureRevision = '2026-01-01T00:00:00.000Z'
    const row = { id: 42, status: 'parseing', updated_at: new Date(captureRevision), moderation_result: 0 }
    const db: any = {
      sr_bookmark: {
        updateMany: vi.fn(async ({ where, data }) => {
          if (where.id !== row.id || where.updated_at.getTime() !== row.updated_at.getTime() || where.status !== row.status) return { count: 0 }
          Object.assign(row, data)
          return { count: 1 }
        })
      }
    }
    db.$transaction = (run: any) => run(db)
    const forkRepo = new BookmarkForkRepo(() => db)
    cs.setCaptureStatus = CrawlService.prototype.setCaptureStatus.bind({ snapshotRepo: forkRepo } as any) as any
    const bookmarks = new BookmarkRepo({} as any, () => db)
    ;(bs as any).updateBookmarkModerationResult = bookmarks.updateBookmarkModerationResult.bind(bookmarks)
    bs.getBookmarkTitleAndTextContentTry.mockResolvedValue({ title: 'Cached', textContent: 'Cached body with enough text for moderation', privateUser: 0 })
    mockResolveMap.set(SlaxAlertBotClient, { crawl: { pushMessage: vi.fn() } })
    const spy = vi.spyOn(OpenAIModerationClient.prototype, 'moderateContent').mockResolvedValue(ModerationResult.NORMAL)
    try {
      await runWorkflow(wf, { captureRevision, importTaskId: 77 })
      expect(row.status).toBe('success')
      expect(row.updated_at.getTime()).toBeGreaterThan(new Date(captureRevision).getTime())
      expect(uph.processContentPostProcessing).toHaveBeenCalledOnce()
      expect(bs.updateBookmarkImportRelationStatus).toHaveBeenCalledWith(1, 42, 77, 1)
      expect(imp.incrImportTask).toHaveBeenCalledWith(expect.anything(), 1, 77, 1, 0)
      expect(cs.sendAddBookmarkStepEvent).toHaveBeenCalledWith(1, 42, 'example.com', 'complete', 'success')
    } finally {
      spy.mockRestore()
    }
  })

  test('历史公开文章已有内容 → 跳过 fetch/parse，直接 post-processing', async () => {
    const { wf, cs, bs, uph } = wireWorkflow()
    bs.getBookmarkTitleAndTextContentTry.mockResolvedValue({ title: 'Cached', textContent: 'Cached body', byline: 'Author', privateUser: 0 })
    const step = createMockStep()

    await runWorkflow(wf, {}, step)

    expect(step.do.mock.calls.map(call => call[0])).toContain('release-cached-capture')
    expect(cs.setCaptureStatus).toHaveBeenCalledWith(expect.anything(), 42, 'success')
    expect(bs.updateBookmarkStatus).toHaveBeenCalledWith(42, 'success')
    expect(cs.setCaptureStatus.mock.invocationCallOrder[0]).toBeLessThan(uph.processContentPostProcessing.mock.invocationCallOrder[0])
    expect(cs.fetchRegular).not.toHaveBeenCalled()
    expect(cs.fetchTwitterData).not.toHaveBeenCalled()
    expect(cs.sendAddBookmarkStepEvent).toHaveBeenCalledWith(1, 42, 'example.com', 'content_fetch_cached', 'success')
    expect(uph.processContentPostProcessing).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      expect.objectContaining({ title: 'Cached', textContent: 'Cached body', byline: 'Author' })
    )
  })

  test('a superseded cached capture exits before post-processing or import progress', async () => {
    const { wf, cs, bs, uph, imp } = wireWorkflow()
    bs.getBookmarkTitleAndTextContentTry.mockResolvedValue({ title: 'Cached', textContent: 'Cached body', privateUser: 0 })
    cs.setCaptureStatus.mockResolvedValue(false)
    await runWorkflow(wf, { importTaskId: 77 })
    expect(cs.setCaptureStatus).toHaveBeenCalledWith(expect.anything(), 42, 'success')
    expect(uph.processContentPostProcessing).not.toHaveBeenCalled()
    expect(bs.updateBookmarkImportRelationStatus).not.toHaveBeenCalled()
    expect(imp.incrImportTask).not.toHaveBeenCalled()
    expect(cs.fetchRegular).not.toHaveBeenCalled()
  })

  test('私有文章已有内容 → 重新 fetch/parse，不复用缓存', async () => {
    const { wf, cs, bs } = wireWorkflow()
    bs.getBookmarkTitleAndTextContentTry.mockResolvedValue({ title: 'Old', textContent: 'Old body', byline: 'Author', privateUser: 1 })
    cs.fetchRegular.mockResolvedValue({ content: '<p>new</p>', url: 'https://example.com/article', title: 'New' })
    cs.parseAndSaveContent.mockResolvedValue(STANDARD_CRAWL_RESULT)

    await runWorkflow(wf)

    expect(cs.claimCapture).toHaveBeenCalledWith(expect.anything(), 42)
    expect(cs.fetchRegular).toHaveBeenCalled()
    expect(cs.parseAndSaveContent).toHaveBeenCalled()
    expect(cs.sendAddBookmarkStepEvent).not.toHaveBeenCalledWith(1, 42, 'example.com', 'content_fetch_cached', 'success')
  })
})

describe('CrawlWorkflow skipParse cached re-save branch', () => {
  const stored = { id: 42, status: 'success', target_url: 'https://example.com/article', private_user: 1, content_key: 'html/body/cached.html' }

  test('repairs stored-original PDF metadata then admits maintenance and post-processing without capture or parse', async () => {
    const { wf, cs, bs, uph } = wireWorkflow()
    bs.getBookmarkById.mockResolvedValue({ ...stored, content_key: 'pdf/body/cached.pdf' })
    bs.getBookmarkTitleAndTextContentTry.mockResolvedValue({ title: 'Cached', textContent: 'Cached body' })
    const step = createMockStep()

    await runWorkflow(wf, { skipParse: true, repairPdfMetadata: true }, step)

    expect(step.do.mock.calls.map(call => call[0])).toEqual(['repair-pdf-metadata', 'vector-maintenance', 'post-processing'])
    expect(bs.repairCachedPdfMetadata).toHaveBeenCalledOnce()
    expect(uph.processVectorMaintenance).toHaveBeenCalledExactlyOnceWith(expect.anything(), { userId: 1, bookmarkId: 42 })
    expect(uph.processContentPostProcessing).toHaveBeenCalledOnce()
    expect(cs.claimCapture).not.toHaveBeenCalled()
    expect(cs.fetchRegular).not.toHaveBeenCalled()
    expect(cs.parseAndSaveContent).not.toHaveBeenCalled()
    expect(bs.updateBookmarkStatus).not.toHaveBeenCalled()
    expect(cs.setCaptureStatus).not.toHaveBeenCalled()
  })

  test('runs legacy post-processing but still reports a failed v5 maintenance admission', async () => {
    const { wf, cs, bs, uph } = wireWorkflow()
    bs.getBookmarkById.mockResolvedValue(stored)
    bs.getBookmarkTitleAndTextContentTry.mockResolvedValue({ title: 'Cached', textContent: 'Cached body' })
    uph.processVectorMaintenance.mockRejectedValueOnce(new Error('admission unavailable'))

    await expect(runWorkflow(wf, { skipParse: true })).rejects.toThrow('admission unavailable')

    expect(uph.processContentPostProcessing).toHaveBeenCalledOnce()
    expect(bs.repairCachedPdfMetadata).not.toHaveBeenCalled()
    expect(cs.claimCapture).not.toHaveBeenCalled()
    expect(cs.fetchRegular).not.toHaveBeenCalled()
    expect(bs.updateBookmarkStatus).not.toHaveBeenCalled()
  })

  test('does nothing when the stored source is not successful', async () => {
    const { wf, cs, bs, uph } = wireWorkflow()
    bs.getBookmarkById.mockResolvedValue({ ...stored, status: 'pending' })
    const step = createMockStep()

    await runWorkflow(wf, { skipParse: true, repairPdfMetadata: true }, step)

    expect(step.do).not.toHaveBeenCalled()
    expect(uph.processVectorMaintenance).not.toHaveBeenCalled()
    expect(uph.processContentPostProcessing).not.toHaveBeenCalled()
    expect(bs.repairCachedPdfMetadata).not.toHaveBeenCalled()
    expect(cs.claimCapture).not.toHaveBeenCalled()
  })
})

describe('CrawlWorkflow 社交媒体路由 + parse step', () => {
  test('twitter URL → fetchTwitterData + parse step 调 parseAndSaveTwitter', async () => {
    const { wf, cs, env } = wireWorkflow()
    const twitterData = { kind: 'tweet', tweetInfo: { text: 'hello' } }
    cs.fetchTwitterData.mockResolvedValue(twitterData)
    cs.parseAndSaveTwitter.mockResolvedValue(STANDARD_CRAWL_RESULT)

    await runWorkflow(wf, { url: 'https://x.com/user/status/123' })

    expect(cs.fetchTwitterData).toHaveBeenCalled()
    expect(cs.parseAndSaveTwitter).toHaveBeenCalled()
    expect(env.CONTENT_VALIDATION_WORKFLOW.create).toHaveBeenCalledWith(
      expect.objectContaining({ params: expect.objectContaining({ bookmarkId: 42, contentKey: STANDARD_CRAWL_RESULT.contentKey }) })
    )
  })

  test('xhs URL → fetchXhsData + parse step 调 parseAndSaveXhs', async () => {
    const { wf, cs } = wireWorkflow()
    cs.fetchXhsData.mockResolvedValue({ title: 'note' })
    cs.parseAndSaveXhs.mockResolvedValue(STANDARD_CRAWL_RESULT)

    await runWorkflow(wf, { url: 'https://www.xiaohongshu.com/explore/abc' })

    expect(cs.fetchXhsData).toHaveBeenCalled()
    expect(cs.parseAndSaveXhs).toHaveBeenCalled()
  })

  test('weibo URL → fetchWeiboData + parseAndSaveWeibo', async () => {
    const { wf, cs } = wireWorkflow()
    cs.fetchWeiboData.mockResolvedValue({ id: '1', text: 'hi' })
    cs.parseAndSaveWeibo.mockResolvedValue(STANDARD_CRAWL_RESULT)

    await runWorkflow(wf, { url: 'https://weibo.com/123/abc' })

    expect(cs.fetchWeiboData).toHaveBeenCalled()
    expect(cs.parseAndSaveWeibo).toHaveBeenCalled()
  })

  test('reddit URL → fetchRedditData + parseAndSaveReddit', async () => {
    const { wf, cs } = wireWorkflow()
    cs.fetchRedditData.mockResolvedValue({ title: 'Post' })
    cs.parseAndSaveReddit.mockResolvedValue(STANDARD_CRAWL_RESULT)

    await runWorkflow(wf, { url: 'https://www.reddit.com/r/test/comments/abc/title' })

    expect(cs.fetchRedditData).toHaveBeenCalled()
    expect(cs.parseAndSaveReddit).toHaveBeenCalled()
  })

  test('zhihu URL → fetchZhihuData + parse step 调 parseAndSaveZhihu', async () => {
    const { wf, cs } = wireWorkflow()
    cs.fetchZhihuData.mockResolvedValue({ content: '<article data-content-type="qa">QA</article>', title: 'Question', author: '知乎回答' })
    cs.parseAndSaveZhihu.mockResolvedValue(STANDARD_CRAWL_RESULT)

    await runWorkflow(wf, { url: 'https://www.zhihu.com/question/123' })

    expect(cs.fetchZhihuData).toHaveBeenCalled()
    expect(cs.parseAndSaveZhihu).toHaveBeenCalled()
    expect(cs.parseAndSaveContent).not.toHaveBeenCalled()
  })
})

describe('CrawlWorkflow inlineContent 分支', () => {
  test('inlineContent + 非社交 → 使用 inline 内容 (跳过 fetchRegular)', async () => {
    const { wf, cs } = wireWorkflow()
    cs.parseAndSaveContent.mockResolvedValue(STANDARD_CRAWL_RESULT)

    await runWorkflow(wf, { inlineContent: '<p>inline</p>' })

    expect(cs.fetchRegular).not.toHaveBeenCalled()
    expect(cs.parseAndSaveContent).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ content: '<p>inline</p>' }), 42, 'ub-test-uuid')
  })

  test('inlineContent + 社交媒体 → 忽略 inline, 走平台 fetch', async () => {
    const { wf, cs } = wireWorkflow()
    const twitterData = { kind: 'tweet', tweetInfo: { text: 'tw' } }
    cs.fetchTwitterData.mockResolvedValue(twitterData)
    cs.parseAndSaveTwitter.mockResolvedValue(STANDARD_CRAWL_RESULT)

    await runWorkflow(wf, { url: 'https://x.com/user/status/1', inlineContent: '<p>ignored</p>', useWebxtract: true })

    expect(cs.fetchTwitterData).toHaveBeenCalled()
    expect(cs.parseAndSaveContent).not.toHaveBeenCalled()
  })
})

describe('CrawlWorkflow weixin 路由', () => {
  test('weixin 成功 → fetchWeixin + parseAndSaveWeixin 同 step 完成，返回 parsed', async () => {
    const { wf, cs, uph } = wireWorkflow()
    cs.fetchWeixin.mockResolvedValue({ source: 'tikhub', content: { title: 'WX', nick_name: 'n', content_noencode: '<p>wechat</p>' } })
    cs.parseAndSaveWeixin.mockResolvedValue(STANDARD_CRAWL_RESULT)

    await runWorkflow(wf, { url: 'https://mp.weixin.qq.com/s?__biz=M&mid=1' })

    expect(cs.fetchWeixin).toHaveBeenCalled()
    expect(cs.parseAndSaveWeixin).toHaveBeenCalled()
    expect(uph.processContentPostProcessing).toHaveBeenCalled()
  })

  test('PDF Labs rejection is terminal, marks the pending save failed, and skips fault alerts and HTML parsing', async () => {
    const { wf, bs, cs, uph } = wireWorkflow()
    bs.capturePdf.mockRejectedValue(new MultiLangError(ErrorName.LAB_FEATURE_DISABLED, 400, { en: 'PDF bookmarks are still in Labs' }))
    await expect(runWorkflow(wf, { url: 'https://example.com/download' })).rejects.toMatchObject({
      name: 'NonRetryableError',
      message: expect.stringContaining('pdf_lab_disabled:')
    })
    expect(bs.updateBookmarkStatus).toHaveBeenCalledWith(42, 'failed')
    expect(cs.pushBookmarkFailureAlert).not.toHaveBeenCalled()
    expect(cs.fetchRegular).not.toHaveBeenCalled()
    expect(uph.processContentPostProcessing).not.toHaveBeenCalled()
  })

  test('weixin 业务终态 (WEIXIN_ENV_ABNORMAL) → NonRetryableError → FAILED', async () => {
    const { wf, cs, bs } = wireWorkflow()
    cs.fetchWeixin.mockRejectedValue(new MultiLangError(ErrorName.WEIXIN_ENV_ABNORMAL, 500, { en: 'env abnormal' }))

    await expect(runWorkflow(wf, { url: 'https://mp.weixin.qq.com/s?__biz=M&mid=1' })).rejects.toThrow()

    expect(bs.updateBookmarkStatus).toHaveBeenCalledWith(42, 'failed')
    expect(cs.pushBookmarkFailureAlert).toHaveBeenCalledWith(1, 'workflow_fetch.business_terminal', expect.objectContaining({ bookmark_id: 42 }))
  })

  test('weixin 业务终态 (DAJIALA_ARTICLE_UNAVAILABLE) → NonRetryableError → FAILED', async () => {
    const { wf, cs, bs } = wireWorkflow()
    cs.fetchWeixin.mockRejectedValue(new MultiLangError(ErrorName.DAJIALA_ARTICLE_UNAVAILABLE, 404, { en: 'unavailable' }))

    await expect(runWorkflow(wf, { url: 'https://mp.weixin.qq.com/s?__biz=M&mid=1' })).rejects.toThrow()

    expect(bs.updateBookmarkStatus).toHaveBeenCalledWith(42, 'failed')
  })

  test('weixin 图片流 (tikhub item_show_type=8) → 短正文不触发 soft404，但触发内容验证', async () => {
    const { wf, cs, env } = wireWorkflow()
    cs.fetchWeixin.mockResolvedValue({ source: 'tikhub', content: { title: 'WX', nick_name: 'n', content_noencode: '<p>x</p>', item_show_type: 8 } })
    cs.parseAndSaveWeixin.mockResolvedValue({ ...STANDARD_CRAWL_RESULT, textContent: 'Short' })

    await runWorkflow(wf, { url: 'https://mp.weixin.qq.com/s?__biz=M&mid=1' })

    const alertCalls = cs.pushBookmarkFailureAlert.mock.calls
    expect(alertCalls.every((c: any[]) => c[1] !== 'workflow_parse.soft_404')).toBe(true)
    expect(env.CONTENT_VALIDATION_WORKFLOW.create).toHaveBeenCalledWith(
      expect.objectContaining({ params: expect.objectContaining({ bookmarkId: 42, contentKey: STANDARD_CRAWL_RESULT.contentKey }) })
    )
  })

  test('weixin 图片流 (legacy #js_image_desc) → 视为社媒：短正文不触发 soft404', async () => {
    const { wf, cs } = wireWorkflow()
    cs.fetchWeixin.mockResolvedValue({ source: 'legacy', fetchRes: { content: '<div id="js_image_desc">imgs</div>', url: 'https://mp.weixin.qq.com/s/x', title: 'WX' } })
    cs.parseAndSaveWeixin.mockResolvedValue({ ...STANDARD_CRAWL_RESULT, textContent: 'Short' })

    await runWorkflow(wf, { url: 'https://mp.weixin.qq.com/s?__biz=M&mid=1' })

    const alertCalls = cs.pushBookmarkFailureAlert.mock.calls
    expect(alertCalls.every((c: any[]) => c[1] !== 'workflow_parse.soft_404')).toBe(true)
  })

  test('weixin parse 失败 → 归到 fetch step 失败路径 (exhausted) + FAILED', async () => {
    const { wf, cs, bs } = wireWorkflow()
    cs.fetchWeixin.mockResolvedValue({ source: 'tikhub', content: { title: 'WX', nick_name: 'n', content_noencode: '<p>wechat</p>' } })
    // parse 现在与 fetch 同 step：失败走 fetch 的重试/失败路径，而非旧的独立 parse step
    cs.parseAndSaveWeixin.mockRejectedValue(new Error('parse boom'))

    await expect(runWorkflow(wf, { url: 'https://mp.weixin.qq.com/s?__biz=M&mid=1' })).rejects.toThrow()

    expect(bs.updateBookmarkStatus).toHaveBeenCalledWith(42, 'failed')
    expect(cs.pushBookmarkFailureAlert).toHaveBeenCalledWith(1, 'workflow_fetch.exhausted', expect.objectContaining({ bookmark_id: 42 }))
  })
})

describe('CrawlWorkflow fetch 失败路径', () => {
  test('fetch 异常 (retries exhausted) → FAILED + alert(exhausted)', async () => {
    const { wf, cs, bs } = wireWorkflow()
    cs.fetchRegular.mockRejectedValue(new Error('network timeout'))

    await expect(runWorkflow(wf)).rejects.toThrow('network timeout')

    expect(bs.updateBookmarkStatus).toHaveBeenCalledWith(42, 'failed')
    expect(cs.pushBookmarkFailureAlert).toHaveBeenCalledWith(1, 'workflow_fetch.exhausted', expect.objectContaining({ bookmark_id: 42, error: 'network timeout' }))
  })

  test('fetch 失败 + importTaskId → 更新 import relation(status=2) + incr(0,1)', async () => {
    const { wf, cs, bs, imp } = wireWorkflow()
    cs.fetchRegular.mockRejectedValue(new Error('fail'))

    await expect(runWorkflow(wf, { importTaskId: 99 })).rejects.toThrow()

    expect(bs.updateBookmarkImportRelationStatus).toHaveBeenCalledWith(1, 42, 99, 2)
    expect(imp.incrImportTask).toHaveBeenCalledWith(expect.anything(), 1, 99, 0, 1)
  })

  test('fetch 失败 + 无 importTaskId → 不更新 import', async () => {
    const { wf, bs, cs } = wireWorkflow()
    cs.fetchRegular.mockRejectedValue(new Error('fail'))

    await expect(runWorkflow(wf)).rejects.toThrow()

    expect(bs.updateBookmarkImportRelationStatus).not.toHaveBeenCalled()
  })
})

describe('CrawlWorkflow parse step 失败路径', () => {
  test('parseAndSaveTwitter 异常 → FAILED + alert(workflow_parse.error)', async () => {
    const { wf, cs, bs } = wireWorkflow()
    cs.fetchTwitterData.mockResolvedValue({ kind: 'tweet', tweetInfo: { text: 'hi' } })
    cs.parseAndSaveTwitter.mockRejectedValue(new Error('parse boom'))

    await expect(runWorkflow(wf, { url: 'https://x.com/user/status/1' })).rejects.toThrow()

    expect(bs.updateBookmarkStatus).toHaveBeenCalledWith(42, 'failed')
    expect(cs.pushBookmarkFailureAlert).toHaveBeenCalledWith(1, 'workflow_parse.error', expect.objectContaining({ bookmark_id: 42 }))
  })

  test('parse 失败 + importTaskId → 更新 import relation', async () => {
    const { wf, cs, bs, imp } = wireWorkflow()
    cs.fetchTwitterData.mockResolvedValue({ kind: 'tweet', tweetInfo: {} })
    cs.parseAndSaveTwitter.mockRejectedValue(new Error('parse fail'))

    await expect(runWorkflow(wf, { url: 'https://x.com/user/status/1', importTaskId: 50 })).rejects.toThrow()

    expect(bs.updateBookmarkImportRelationStatus).toHaveBeenCalledWith(1, 42, 50, 2)
    expect(imp.incrImportTask).toHaveBeenCalledWith(expect.anything(), 1, 50, 0, 1)
  })
})

describe('CrawlWorkflow 软 404 + 内容验证', () => {
  test('textContent < 15 chars + 非社交 → soft 404 alert', async () => {
    const { wf, cs } = wireWorkflow()
    cs.fetchRegular.mockResolvedValue({ content: '<p>x</p>', url: 'https://example.com/article', title: 'T' })
    cs.parseAndSaveContent.mockResolvedValue({ ...STANDARD_CRAWL_RESULT, textContent: 'Short' })

    await runWorkflow(wf)

    expect(cs.pushBookmarkFailureAlert).toHaveBeenCalledWith(1, 'workflow_parse.soft_404', expect.objectContaining({ bookmark_id: 42 }))
  })

  test('textContent < 15 + 社交媒体 → 不触发 soft 404', async () => {
    const { wf, cs } = wireWorkflow()
    cs.fetchTwitterData.mockResolvedValue({ kind: 'tweet', tweetInfo: { text: 'hi' } })
    cs.parseAndSaveTwitter.mockResolvedValue({ ...STANDARD_CRAWL_RESULT, textContent: 'Short' })

    await runWorkflow(wf, { url: 'https://x.com/user/status/1' })

    const alertCalls = cs.pushBookmarkFailureAlert.mock.calls
    expect(alertCalls.every((c: any[]) => c[1] !== 'workflow_parse.soft_404')).toBe(true)
  })

  test('正常内容 + 有 contentKey → 触发 CONTENT_VALIDATION_WORKFLOW', async () => {
    const { wf, cs, env } = wireWorkflow()
    cs.fetchRegular.mockResolvedValue({ content: '<p>x</p>', url: 'https://example.com/article', title: 'T' })
    cs.parseAndSaveContent.mockResolvedValue(STANDARD_CRAWL_RESULT)

    await runWorkflow(wf)

    expect(env.CONTENT_VALIDATION_WORKFLOW.create).toHaveBeenCalledWith(
      expect.objectContaining({
        params: expect.objectContaining({ bookmarkId: 42, contentKey: STANDARD_CRAWL_RESULT.contentKey })
      })
    )
  })

  test('soft 404 → CONTENT_VALIDATION_WORKFLOW 不触发', async () => {
    const { wf, cs, env } = wireWorkflow()
    cs.fetchRegular.mockResolvedValue({ content: '<p>x</p>', url: 'https://example.com/article', title: 'T' })
    cs.parseAndSaveContent.mockResolvedValue({ ...STANDARD_CRAWL_RESULT, textContent: 'Tiny' })

    await runWorkflow(wf)

    expect(env.CONTENT_VALIDATION_WORKFLOW.create).not.toHaveBeenCalled()
  })

  test('CONTENT_VALIDATION_WORKFLOW.create 失败 → alert + workflow 继续', async () => {
    const { wf, cs, env, uph } = wireWorkflow()
    cs.fetchRegular.mockResolvedValue({ content: '<p>x</p>', url: 'https://example.com/article', title: 'T' })
    cs.parseAndSaveContent.mockResolvedValue(STANDARD_CRAWL_RESULT)
    env.CONTENT_VALIDATION_WORKFLOW.create.mockRejectedValue(new Error('create failed'))

    await runWorkflow(wf)

    expect(cs.pushBookmarkFailureAlert).toHaveBeenCalledWith(1, 'post_processing.content_validation', expect.objectContaining({ bookmark_id: 42 }))
    expect(uph.processContentPostProcessing).toHaveBeenCalled()
  })
})

describe('CrawlWorkflow post-processing step', () => {
  test('admits an empty-text PDF in its own durable step', async () => {
    const { wf, bs, uph } = wireWorkflow()
    bs.capturePdf.mockResolvedValue(true)
    bs.getBookmarkById.mockResolvedValue({ title: 'Scan', content_key: 'pdf/body/scan.pdf', content_md_key: '' })
    const step = createMockStep()
    await runWorkflow(wf, {}, step)
    expect(step.do.mock.calls.map(call => call[0])).toContain('vector-maintenance')
    expect(uph.processVectorMaintenance).toHaveBeenCalledExactlyOnceWith(expect.anything(), { userId: 1, bookmarkId: 42 })
    expect(uph.processContentPostProcessing).not.toHaveBeenCalled()
    expect(uph.processPostHandler).not.toHaveBeenCalled()
  })

  test('legacy postprocessing failure cannot prevent the independent admission step', async () => {
    const { wf, cs, uph } = wireWorkflow()
    cs.fetchRegular.mockResolvedValue({ content: '<p>Article</p>', url: 'https://example.com/article', title: 'Article' })
    cs.parseAndSaveContent.mockResolvedValue(STANDARD_CRAWL_RESULT)
    uph.processContentPostProcessing.mockRejectedValue(new Error('legacy unavailable'))
    await runWorkflow(wf)
    expect(uph.processVectorMaintenance).toHaveBeenCalledTimes(1)
    expect(cs.parseAndSaveContent.mock.invocationCallOrder[0]).toBeLessThan(uph.processVectorMaintenance.mock.invocationCallOrder[0])
    expect(uph.processVectorMaintenance.mock.invocationCallOrder[0]).toBeLessThan(uph.processContentPostProcessing.mock.invocationCallOrder[0])
  })

  test.each(['crawl', 'import'] as const)('%s admission failure preserves postprocessing and import progress without false completion', async kind => {
    const { wf: crawl, env, cs, bs, uph, imp } = wireWorkflow()
    const wf = kind === 'crawl' ? crawl : Object.assign(new (ImportParseWorkflow as any)(), { ctx: {}, env })
    bs.getBookmarkTitleAndTextContentTry.mockResolvedValue({ ...STANDARD_CRAWL_RESULT, privateUser: 0 })
    uph.processVectorMaintenance.mockRejectedValue(new Error('admission unavailable'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const step = createMockStep()
    try {
      await expect(runWorkflow(wf, { importTaskId: 77 }, step)).rejects.toThrow('admission unavailable')
      expect(cs.setCaptureStatus).not.toHaveBeenCalledWith(expect.anything(), 42, 'failed')
      expect(cs.fetchRegular).not.toHaveBeenCalled()
      expect(uph.processContentPostProcessing).toHaveBeenCalledOnce()
      expect(bs.updateBookmarkImportRelationStatus).toHaveBeenCalledWith(1, 42, 77, 1)
      expect(imp.incrImportTask).toHaveBeenCalledWith(expect.anything(), 1, 77, 1, 0)
      expect(step.do.mock.calls.map(call => call[0]).slice(-3)).toEqual(['vector-maintenance', 'post-processing', 'update-import'])
      expect(cs.sendAddBookmarkStepEvent).not.toHaveBeenCalledWith(1, 42, 'example.com', 'complete', 'success')
      expect(log).toHaveBeenCalledWith(`[vector-maintenance] ${kind} admission failed`, { userId: 1, bookmarkId: 42 }, expect.any(Error))
    } finally {
      log.mockRestore()
    }
  })

  test('processContentPostProcessing 接收正确参数', async () => {
    const { wf, cs, uph } = wireWorkflow()
    cs.fetchRegular.mockResolvedValue({ content: '<p>x</p>', url: 'https://example.com/article', title: 'T' })
    cs.parseAndSaveContent.mockResolvedValue(STANDARD_CRAWL_RESULT)

    await runWorkflow(wf, { callbackChatId: 555, callbackOriginMessageId: 666, ignoreGenerateTag: true })

    expect(uph.processContentPostProcessing).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        info: expect.objectContaining({
          userId: 1,
          bookmarkId: 42,
          callbackPayload: { chat_id: 555, origin_message_id: 666 },
          ignoreGenerateTag: true
        })
      }),
      expect.objectContaining({ title: STANDARD_CRAWL_RESULT.title })
    )
  })

  test('soft 404 → ignoreGenerateTag 强制为 true', async () => {
    const { wf, cs, uph } = wireWorkflow()
    cs.fetchRegular.mockResolvedValue({ content: '<p>x</p>', url: 'https://example.com/article', title: 'T' })
    cs.parseAndSaveContent.mockResolvedValue({ ...STANDARD_CRAWL_RESULT, textContent: 'Tiny' })

    await runWorkflow(wf, { ignoreGenerateTag: false })

    expect(uph.processContentPostProcessing).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        info: expect.objectContaining({ ignoreGenerateTag: true })
      }),
      expect.anything()
    )
  })

  test('callbackChatId 存在 → initTelegramBot 被调用', async () => {
    const { wf, cs, tg } = wireWorkflow()
    cs.fetchRegular.mockResolvedValue({ content: '<p>x</p>', url: 'https://example.com/article', title: 'T' })
    cs.parseAndSaveContent.mockResolvedValue(STANDARD_CRAWL_RESULT)

    await runWorkflow(wf, { callbackChatId: 100 })

    expect(tg.initTelegramBot).toHaveBeenCalled()
  })

  test('callbackChatId=0 → initTelegramBot 不调用', async () => {
    const { wf, cs, tg } = wireWorkflow()
    cs.fetchRegular.mockResolvedValue({ content: '<p>x</p>', url: 'https://example.com/article', title: 'T' })
    cs.parseAndSaveContent.mockResolvedValue(STANDARD_CRAWL_RESULT)

    await runWorkflow(wf, { callbackChatId: 0 })

    expect(tg.initTelegramBot).not.toHaveBeenCalled()
  })

  test('post-processing 失败 → 不 throw, alert 发送, workflow 完成', async () => {
    const { wf, cs, uph } = wireWorkflow()
    cs.fetchRegular.mockResolvedValue({ content: '<p>x</p>', url: 'https://example.com/article', title: 'T' })
    cs.parseAndSaveContent.mockResolvedValue(STANDARD_CRAWL_RESULT)
    uph.processContentPostProcessing.mockRejectedValue(new Error('post fail'))

    await runWorkflow(wf)

    expect(cs.pushBookmarkFailureAlert).toHaveBeenCalledWith(1, 'post_processing.failed', expect.objectContaining({ error: 'post fail' }))
    expect(cs.sendAddBookmarkStepEvent).toHaveBeenCalledWith(1, 42, 'example.com', 'complete', 'success')
  })
})

describe('ImportParseWorkflow explicit admission', () => {
  test.each(['empty-pdf', 'legacy-failure'] as const)('admits once before legacy postprocessing: %s', async scenario => {
    const { env, bs, uph, imp } = wireWorkflow()
    const wf = new (ImportParseWorkflow as any)()
    wf.ctx = {}
    wf.env = env
    if (scenario === 'empty-pdf') {
      bs.capturePdf.mockResolvedValue(true)
      bs.getBookmarkById.mockResolvedValue({ title: 'Scan', content_md_key: '' })
    } else {
      bs.getBookmarkTitleAndTextContentTry.mockResolvedValue({ ...STANDARD_CRAWL_RESULT, privateUser: 0 })
      uph.processContentPostProcessing.mockRejectedValue(new Error('legacy indexing failed'))
    }
    const step = createMockStep()
    await runWorkflow(wf, { importTaskId: 77 }, step)
    expect(step.do.mock.calls.map(call => call[0])).toEqual(['claim-capture', 'fetch', 'vector-maintenance', 'post-processing', 'update-import'])
    expect(uph.processVectorMaintenance).toHaveBeenCalledExactlyOnceWith(expect.anything(), { userId: 1, bookmarkId: 42 })
    expect(uph.processPostHandler).not.toHaveBeenCalled()
    expect(imp.incrImportTask).toHaveBeenCalledWith(expect.anything(), 1, 77, 1, 0)
  })
})

describe('CrawlWorkflow import 追踪', () => {
  test('成功 + importTaskId → update-import step 调用 (status=1, incr 1,0)', async () => {
    const { wf, cs, bs, imp } = wireWorkflow()
    cs.fetchRegular.mockResolvedValue({ content: '<p>x</p>', url: 'https://example.com/article', title: 'T' })
    cs.parseAndSaveContent.mockResolvedValue(STANDARD_CRAWL_RESULT)

    await runWorkflow(wf, { importTaskId: 77 })

    expect(bs.updateBookmarkImportRelationStatus).toHaveBeenCalledWith(1, 42, 77, 1)
    expect(imp.incrImportTask).toHaveBeenCalledWith(expect.anything(), 1, 77, 1, 0)
  })

  test('无 importTaskId → update-import step 不执行', async () => {
    const { wf, cs, bs, imp } = wireWorkflow()
    cs.fetchRegular.mockResolvedValue({ content: '<p>x</p>', url: 'https://example.com/article', title: 'T' })
    cs.parseAndSaveContent.mockResolvedValue(STANDARD_CRAWL_RESULT)

    await runWorkflow(wf)

    const stepCalls = (createMockStep().do as any).mock?.calls ?? []
    expect(bs.updateBookmarkImportRelationStatus).not.toHaveBeenCalled()
    expect(imp.incrImportTask).not.toHaveBeenCalled()
  })

  test('update-import step 失败 → 静默捕获, workflow 完成', async () => {
    const { wf, cs, bs, imp } = wireWorkflow()
    cs.fetchRegular.mockResolvedValue({ content: '<p>x</p>', url: 'https://example.com/article', title: 'T' })
    cs.parseAndSaveContent.mockResolvedValue(STANDARD_CRAWL_RESULT)
    bs.updateBookmarkImportRelationStatus.mockRejectedValue(new Error('db error'))

    await expect(runWorkflow(wf, { importTaskId: 77 })).resolves.toBeUndefined()
  })
})

describe('CrawlWorkflow hostname 提取', () => {
  test('有效 URL → 正确 hostname', async () => {
    const { wf, cs } = wireWorkflow()
    cs.fetchRegular.mockResolvedValue({ content: '<p>x</p>', url: 'https://example.com/article', title: 'T' })
    cs.parseAndSaveContent.mockResolvedValue(STANDARD_CRAWL_RESULT)

    await runWorkflow(wf, { url: 'https://github.com/repo' })

    expect(cs.sendAddBookmarkStepEvent).toHaveBeenCalledWith(1, 42, 'github.com', expect.any(String), expect.any(String))
  })

  test('无效 URL → "unknown"', async () => {
    const { wf, cs } = wireWorkflow()
    cs.fetchRegular.mockResolvedValue({ content: '<p>x</p>', url: 'not-a-url', title: 'T' })
    cs.parseAndSaveContent.mockResolvedValue(STANDARD_CRAWL_RESULT)

    await runWorkflow(wf, { url: 'not-a-url' })

    expect(cs.sendAddBookmarkStepEvent).toHaveBeenCalledWith(1, 42, 'unknown', expect.any(String), expect.any(String))
  })
})

describe('published capture moderation boundaries', () => {
  function wirePublishedCapture() {
    const w = wireWorkflow()
    const revision = new Date('2026-01-01T00:00:00.000Z')
    const row = { id: 42, status: 'success', updated_at: revision, moderation_result: 0 }
    const share = { is_enable: true }
    const db: any = {
      sr_bookmark: {
        updateMany: vi.fn(async ({ where, data }) => {
          if (where.id !== row.id || where.updated_at.getTime() !== row.updated_at.getTime() || where.status !== row.status) return { count: 0 }
          Object.assign(row, data)
          return { count: 1 }
        })
      },
      sr_bookmark_share: { upsert: vi.fn(async ({ update }) => Object.assign(share, update)) }
    }
    db.$transaction = (run: any) => run(db)
    const repo = new BookmarkRepo({} as any, () => db)
    ;(w.bs as any).updateBookmarkModerationResult = repo.updateBookmarkModerationResult.bind(repo)
    const pushMessage = vi.fn().mockResolvedValue(undefined)
    mockResolveMap.set(SlaxAlertBotClient, { crawl: { pushMessage } })
    w.cs.fetchRegular.mockResolvedValue({ content: '<p>An ordinary article with enough text.</p>', url: 'https://example.com/article', title: 'Article' })
    w.cs.parseAndSaveContent.mockResolvedValue({ ...STANDARD_CRAWL_RESULT, publishedRevision: revision.toISOString() })
    return { ...w, row, share, db, revision, pushMessage }
  }

  test.each([
    ['12, 1 ,3', 0],
    ['11,12', 1],
    ['', 1]
  ] as const)('publisher list "%s" dispatches %i quality checks for user 1', async (allowlist, expected) => {
    const { wf, env, uph } = wirePublishedCapture()
    env.PUBLISHER_USER_IDS = allowlist
    const moderate = vi.spyOn(OpenAIModerationClient.prototype, 'moderateContent').mockResolvedValue(ModerationResult.NORMAL)
    try {
      await runWorkflow(wf, { userId: 1 })
      expect(moderate).toHaveBeenCalledOnce()
      expect(env.CONTENT_VALIDATION_WORKFLOW.create).toHaveBeenCalledTimes(expected)
      expect(uph.processContentPostProcessing).toHaveBeenCalledOnce()
    } finally {
      moderate.mockRestore()
    }
  })

  test.each([
    ['https://mp.weixin.qq.com/s/wx', '微信'],
    ['https://x.com/test/status/123', 'Twitter'],
    ['https://x.com/i/article/123', 'Twitter'],
    ['https://example.com/publisher-story', 'example.com'],
    ['https://weibo.com/123/abc', 'weibo.com']
  ])('stores the submitted publisher body without fetching %s', async (url, site) => {
    const { wf, cs, env, revision, uph } = wirePublishedCapture()
    env.PUBLISHER_USER_IDS = '1'
    const capture = vi.fn().mockResolvedValue({ content_key: 'html/body/example.html', publishedRevision: revision.toISOString() })
    const service = Object.assign(Object.create(CrawlService.prototype), { snapshots: { capture } }) as CrawlService
    cs.savePublisherHtml.mockImplementation(service.savePublisherHtml.bind(service))
    const html =
      '<!DOCTYPE html>\n<html lang="en" data-slax-publisher=article><head><title>Submitted title</title><meta name="author" content="Original author"><meta property="article:published_time" content="2026-01-02T03:04:00Z"></head><body><div class="tweet"><blockquote>Source</blockquote><div class="tweet-content">This is the submitted passage.</div><div class="quote-description">Quoted author and post</div><img class="quote-avatar" src="https://example.com/avatar.jpg"><tweet-footer data-reply-count="3" data-retweet-count="4" data-favorite-count="5"></tweet-footer><script>unsafe()</script><a href="javascript:run()">link</a></div></body></html>'
    const moderate = vi.spyOn(OpenAIModerationClient.prototype, 'moderateContent').mockResolvedValue(ModerationResult.NORMAL)
    try {
      await runWorkflow(wf, { url, inlineContent: html })
      expect(cs.resolveShortLink).not.toHaveBeenCalled()
      expect(cs.fetchRegular).not.toHaveBeenCalled()
      expect(cs.fetchWeiboData).not.toHaveBeenCalled()
      expect(cs.fetchWeixin).not.toHaveBeenCalled()
      expect(cs.fetchTwitterData).not.toHaveBeenCalled()
      expect(capture).toHaveBeenCalledOnce()
      const [, , body, meta] = capture.mock.calls[0]
      expect(body.html).toContain('<blockquote>Source</blockquote>')
      expect(body.html).not.toMatch(/javascript:|unsafe\(\)/)
      if (site === 'Twitter') {
        expect(body.html.startsWith('<div class="tweet">')).toBe(true)
        expect(body.html).toContain('class="quote-description"')
        expect(body.html).toContain('class="quote-avatar"')
        for (const attribute of ['data-reply-count="3"', 'data-retweet-count="4"', 'data-favorite-count="5"']) expect(body.html).toContain(attribute)
      }
      expect(meta).toMatchObject({ title: 'Submitted title', byline: 'Original author', site_name: site, published_at: new Date('2026-01-02T03:04:00Z') })
      expect(moderate).toHaveBeenCalledOnce()
      expect(uph.processContentPostProcessing).toHaveBeenCalledOnce()
    } finally {
      moderate.mockRestore()
    }
  })

  test.each([
    ['https://mp.weixin.qq.com/s/photos', '<img src="https://example.com/photo.jpg">', ''],
    ['https://mp.weixin.qq.com/s/photos', '<p>图集</p><img src="https://example.com/photo.jpg">', '图集'],
    ['https://x.com/person/status/123', '<video controls src="https://example.com/movie.mp4"></video>', '']
  ])('stores and moderates the submitted media at %s', async (url, media, text) => {
    const { wf, cs, env, revision } = wirePublishedCapture()
    env.PUBLISHER_USER_IDS = '1'
    const capture = vi.fn().mockResolvedValue({ content_key: 'html/body/media.html', publishedRevision: revision.toISOString() })
    const service = Object.assign(Object.create(CrawlService.prototype), { snapshots: { capture } }) as CrawlService
    cs.savePublisherHtml.mockImplementation(service.savePublisherHtml.bind(service))
    const moderate = vi.spyOn(OpenAIModerationClient.prototype, 'moderateContent').mockResolvedValue(ModerationResult.NORMAL)
    try {
      await runWorkflow(wf, { url, inlineContent: '<html><head><title>Gallery</title></head><body>' + media + '</body></html>' })
      const [, , body] = capture.mock.calls[0]
      expect(body.text).toBe(text)
      expect(body.html).toMatch(/<(?:img|video) [^>]*src="/)
      expect(moderate).toHaveBeenCalledOnce()
      expect(cs.fetchWeixin).not.toHaveBeenCalled()
      expect(cs.fetchTwitterData).not.toHaveBeenCalled()
    } finally {
      moderate.mockRestore()
    }
  })

  test('rejects an empty or stripped media source as terminal before writing a snapshot', async () => {
    const { wf, cs, env } = wireWorkflow()
    env.PUBLISHER_USER_IDS = '1'
    const capture = vi.fn()
    const service = Object.assign(Object.create(CrawlService.prototype), { snapshots: { capture } }) as CrawlService
    cs.savePublisherHtml.mockImplementation(service.savePublisherHtml.bind(service))
    await expect(
      runWorkflow(wf, { url: 'https://mp.weixin.qq.com/s/images', inlineContent: '<html><head><title>Gallery</title></head><body><img src=""><img src="data:,"></body></html>' })
    ).rejects.toMatchObject({ name: 'NonRetryableError' })
    expect(capture).not.toHaveBeenCalled()
  })

  test.each([
    ['2', '<p>not from publisher</p>'],
    ['1', '  ']
  ])('retains platform acquisition outside a publisher HTML save', async (ids, inlineContent) => {
    const { wf, cs, env } = wireWorkflow()
    env.PUBLISHER_USER_IDS = ids
    cs.fetchTwitterData.mockRejectedValue(new Error('platform attempted'))
    await expect(runWorkflow(wf, { url: 'https://x.com/test/status/123', inlineContent })).rejects.toThrow('platform attempted')
    expect(cs.fetchTwitterData).toHaveBeenCalledOnce()
    expect(cs.savePublisherHtml).not.toHaveBeenCalled()
  })

  test('the real ordinary-tweet publisher passes its revision into Workflow moderation and sharing revocation', async () => {
    const { wf, cs, db, row, share, revision } = wirePublishedCapture()
    const fetched: TwitterFetched = {
      kind: 'tweet',
      tweetInfo: {
        text: 'An ordinary tweet that must be moderated.',
        url: 'https://x.com/u/status/1',
        author: { name: 'User', userName: 'u', profilePicture: '' },
        createdAt: '2026-01-01T00:00:00Z',
        quoted_tweet: null
      } as any,
      quoteTweetHtml: ''
    }
    cs.fetchTwitterData.mockResolvedValue(fetched)
    const capture = vi.fn().mockResolvedValue({ content_key: 'html/body/tweet.html', publishedRevision: revision.toISOString() })
    const publisher = Object.assign(Object.create(CrawlService.prototype), { snapshots: { capture } }) as CrawlService
    cs.parseAndSaveTwitter.mockImplementation(publisher.parseAndSaveTwitter.bind(publisher))
    const moderate = vi.spyOn(OpenAIModerationClient.prototype, 'moderateContent').mockResolvedValue(ModerationResult.PORN)
    try {
      await runWorkflow(wf, { url: fetched.tweetInfo.url })
      expect(capture).toHaveBeenCalledOnce()
      expect(moderate).toHaveBeenCalledWith(expect.objectContaining({ text: fetched.tweetInfo.text }))
      expect(db.sr_bookmark.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 42, updated_at: revision, status: 'success' } }))
      expect(row.moderation_result).toBe(ModerationResult.PORN)
      expect(share.is_enable).toBe(false)
    } finally {
      moderate.mockRestore()
    }
  })

  test.each([false, true])('alert failure retries independently and preserves completion (exhausted=%s)', async exhausted => {
    const { wf, cs, bs, imp, uph, env, row, share, db, pushMessage } = wirePublishedCapture()
    const moderate = vi.spyOn(OpenAIModerationClient.prototype, 'moderateContent').mockResolvedValue(ModerationResult.PORN)
    pushMessage.mockImplementation(async () => {
      // The first webhook fails only after the real guarded moderation transaction committed.
      expect(row.moderation_result).toBe(ModerationResult.PORN)
      expect(share.is_enable).toBe(false)
      if (exhausted || pushMessage.mock.calls.length === 1) throw new Error('webhook unavailable')
    })
    const attempts = new Map<string, number>()
    const step = {
      do: vi.fn(async (name: string, options: any, callback?: () => Promise<any>) => {
        const run = typeof options === 'function' ? options : callback!
        for (let attempt = 0; ; attempt++) {
          attempts.set(name, (attempts.get(name) ?? 0) + 1)
          try {
            return await run()
          } catch (error) {
            if (attempt >= (options.retries?.limit ?? 0)) throw error
          }
        }
      })
    }
    try {
      await runWorkflow(wf, { importTaskId: 77 }, step)
      expect(db.sr_bookmark.updateMany).toHaveBeenCalledOnce()
      expect(attempts.get('content-moderation')).toBe(1)
      expect(attempts.get('content-moderation-alert')).toBe(exhausted ? 3 : 2)
      expect(pushMessage).toHaveBeenCalledTimes(exhausted ? 3 : 2)
      expect(env.CONTENT_VALIDATION_WORKFLOW.create).not.toHaveBeenCalled()
      expect(uph.processContentPostProcessing).toHaveBeenCalledOnce()
      expect(cs.sendAddBookmarkStepEvent).toHaveBeenCalledWith(1, 42, 'example.com', 'complete', 'success')
      expect(bs.updateBookmarkImportRelationStatus).toHaveBeenCalledWith(1, 42, 77, 1)
      expect(imp.incrImportTask).toHaveBeenCalledWith(expect.anything(), 1, 77, 1, 0)
    } finally {
      moderate.mockRestore()
    }
  })
})

describe('CrawlWorkflow → YouTube AI article trigger', () => {
  const YT = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'

  function wireYoutube() {
    const w = wireWorkflow()
    const yt = { triggerAfterCrawl: vi.fn().mockResolvedValue(undefined) }
    mockResolveMap.set(YoutubeArticleService, yt)
    mockResolveMap.set(SlaxAlertBotClient, { crawl: { pushMessage: vi.fn().mockResolvedValue(undefined) } })
    ;(w.bs as any).updateBookmarkModerationResult = vi.fn().mockResolvedValue(true)
    ;(w.bs as any).disableBookmarkShare = vi.fn().mockResolvedValue(undefined)
    ;(w.cs as any).fetchYoutubeData = vi.fn().mockResolvedValue({ videoId: 'dQw4w9WgXcQ', title: 'Attention', cues: [] })
    ;(w.cs as any).parseAndSaveYoutube = vi.fn().mockResolvedValue({ ...STANDARD_CRAWL_RESULT, title: 'Attention', publishedRevision: '2026-01-01T00:00:00.000Z' })
    return { ...w, yt }
  }

  test('a YouTube save that passed moderation triggers the article for the saver, inside a step', async () => {
    const { wf, yt } = wireYoutube()
    const step = createMockStep()
    await runWorkflow(wf, { url: YT }, step)
    expect(yt.triggerAfterCrawl).toHaveBeenCalledWith(expect.anything(), 42, 1, 'Attention')
    expect(step.do.mock.calls.map((c: any[]) => c[0])).toContain('youtube-article-trigger')
  })

  test('late moderation uses the published revision and stops stale post-processing', async () => {
    const { wf, bs, yt, uph } = wireYoutube()
    ;(bs as any).updateBookmarkModerationResult.mockResolvedValue(false)
    const spy = vi.spyOn(OpenAIModerationClient.prototype, 'moderateContent').mockResolvedValue(ModerationResult.PORN)
    try {
      await runWorkflow(wf, { url: YT })
      expect((bs as any).updateBookmarkModerationResult).toHaveBeenCalledWith(42, ModerationResult.PORN, { revision: new Date('2026-01-01'), userId: 1 })
      expect((bs as any).disableBookmarkShare).not.toHaveBeenCalled()
      expect(yt.triggerAfterCrawl).not.toHaveBeenCalled()
      expect(uph.processContentPostProcessing).not.toHaveBeenCalled()
    } finally {
      spy.mockRestore()
    }
  })

  test('other routes never trigger it', async () => {
    const { wf, cs, yt } = wireYoutube()
    cs.fetchRegular.mockResolvedValue({ content: '<p>hi</p>', url: 'https://example.com/article', title: 'T' })
    cs.parseAndSaveContent.mockResolvedValue(STANDARD_CRAWL_RESULT)
    await runWorkflow(wf)
    expect(yt.triggerAfterCrawl).not.toHaveBeenCalled()
  })

  test('flagged by moderation → no trigger', async () => {
    const { wf, yt } = wireYoutube()
    const spy = vi.spyOn(OpenAIModerationClient.prototype, 'moderateContent').mockResolvedValue(ModerationResult.PORN)
    await runWorkflow(wf, { url: YT })
    expect(yt.triggerAfterCrawl).not.toHaveBeenCalled()
    spy.mockRestore()
  })

  test('a trigger failure never fails the crawl', async () => {
    const { wf, yt, cs, uph } = wireYoutube()
    yt.triggerAfterCrawl.mockRejectedValue(new Error('pg down'))
    await runWorkflow(wf, { url: YT })
    expect(uph.processContentPostProcessing).toHaveBeenCalled()
    expect(cs.sendAddBookmarkStepEvent).toHaveBeenCalledWith(1, 42, 'www.youtube.com', 'complete', 'success')
  })
})

describe('CrawlWorkflow → podcast route', () => {
  const XYZ = 'https://www.xiaoyuzhoufm.com/episode/6ac821ae848a38b151b0d593'
  const INFO = { kind: 'xiaoyuzhou', pageUrl: XYZ, audioUrl: 'https://media.xyzcdn.net/a.m4a', title: 'E255' }

  function wirePodcast(labOn: boolean) {
    const w = wireWorkflow()
    const pod = { triggerAfterCrawl: vi.fn().mockResolvedValue(undefined) }
    // A podcast link is not a gated save route, so the URL gate always passes
    const lab = { isEnabled: vi.fn().mockResolvedValue(labOn), assertUrlAllowed: vi.fn().mockResolvedValue(undefined) }
    mockResolveMap.set(PodcastService, pod)
    mockResolveMap.set(LabService, lab)
    mockResolveMap.set(SlaxAlertBotClient, { crawl: { pushMessage: vi.fn().mockResolvedValue(undefined) } })
    ;(w.bs as any).updateBookmarkModerationResult = vi.fn().mockResolvedValue(true)
    ;(w.bs as any).disableBookmarkShare = vi.fn().mockResolvedValue(undefined)
    ;(w.cs as any).fetchPodcastData = vi.fn().mockResolvedValue(INFO)
    ;(w.cs as any).parseAndSavePodcast = vi.fn().mockResolvedValue({ ...STANDARD_CRAWL_RESULT, title: 'E255', publishedRevision: '2026-01-01T00:00:00.000Z' })
    w.cs.fetchRegular.mockResolvedValue({ content: '<p>page</p>', url: XYZ, title: 'T' })
    w.cs.parseAndSaveContent.mockResolvedValue(STANDARD_CRAWL_RESULT)
    return { ...w, pod, lab }
  }

  test('Labs on: the episode is saved by the podcast path and triggered inside a step', async () => {
    const { wf, cs, pod, lab } = wirePodcast(true)
    const step = createMockStep()
    await runWorkflow(wf, { url: XYZ }, step)
    expect(lab.isEnabled).toHaveBeenCalledWith(1, 'podcast')
    expect((cs as any).parseAndSavePodcast).toHaveBeenCalledWith(expect.anything(), INFO, 42, expect.any(String))
    expect(cs.fetchRegular).not.toHaveBeenCalled()
    expect(pod.triggerAfterCrawl).toHaveBeenCalledWith(expect.anything(), 42, 1)
    expect(step.do.mock.calls.map((c: any[]) => c[0])).toContain('podcast-trigger')
  })

  test('Labs off: the link is saved as a normal page, nothing podcast runs', async () => {
    const { wf, cs, pod } = wirePodcast(false)
    await runWorkflow(wf, { url: XYZ })
    expect((cs as any).fetchPodcastData).not.toHaveBeenCalled()
    expect(cs.parseAndSaveContent).toHaveBeenCalled()
    expect(pod.triggerAfterCrawl).not.toHaveBeenCalled()
  })

  test('not an episode after all (a feed without audio): normal page', async () => {
    const { wf, cs, pod } = wirePodcast(true)
    ;(cs as any).fetchPodcastData.mockResolvedValue(null)
    await runWorkflow(wf, { url: 'https://example.com/blog/feed' })
    expect(cs.parseAndSaveContent).toHaveBeenCalled()
    expect(pod.triggerAfterCrawl).not.toHaveBeenCalled()
  })

  test('a normal link never asks Labs', async () => {
    const { wf, lab } = wirePodcast(true)
    await runWorkflow(wf)
    expect(lab.isEnabled).not.toHaveBeenCalled()
  })

  test.each([
    { labs: true, annotated: false },
    { labs: false, annotated: false },
    { labs: true, annotated: true }
  ])('resolves a Pocket Casts share through the real resolver: %o', async ({ labs, annotated }) => {
    const short = 'https://pca.st/6rpkp8cj'
    const episode = 'https://pocketcasts.com/podcast/show/642bf450-e9fa-013a-da18-0acc26574db2/episode/d5287eb5-5416-4c58-9b7c-d1ba6d7f8fc8'
    const info = { ...INFO, kind: 'pocketcasts', pageUrl: episode }
    const { wf, cs, bs, pod } = wirePodcast(labs)
    cs.resolveShortLink.mockImplementation((ctx, url) => CrawlService.prototype.resolveShortLink.call(cs as unknown as CrawlService, ctx, url))
    cs.keepsAnnotatedBody.mockResolvedValue(annotated)
    cs.fetchPodcastData.mockResolvedValue(info)
    bs.getUserBookmark.mockResolvedValue({ id: 1, uuid: 'existing-uuid', user_id: 1, bookmark_id: 42 })
    if (annotated) {
      bs.getBookmarkById.mockResolvedValue({ id: 42, title: 'Kept', content_md_key: 'md/kept.md' })
      bs.getBookmarkContent.mockResolvedValue('Existing annotated notes')
    }
    const fetch = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 302, headers: { Location: episode } }))
    try {
      await runWorkflow(wf, { url: short })
      expect(fetch).toHaveBeenCalledExactlyOnceWith(short, expect.objectContaining({ redirect: 'manual' }))
      if (labs && !annotated) {
        expect(cs.fetchPodcastData).toHaveBeenCalledWith(episode, expect.anything())
        expect(cs.parseAndSavePodcast).toHaveBeenCalledWith(expect.anything(), info, 42, 'existing-uuid')
        expect(cs.fetchRegular).not.toHaveBeenCalled()
        expect(pod.triggerAfterCrawl).toHaveBeenCalledWith(expect.anything(), 42, 1)
      } else {
        expect(cs.fetchPodcastData).not.toHaveBeenCalled()
        expect(pod.triggerAfterCrawl).not.toHaveBeenCalled()
        if (annotated) {
          expect(cs.fetchRegular).not.toHaveBeenCalled()
          expect(cs.setCaptureStatus).toHaveBeenCalledWith(expect.anything(), 42, 'success')
        } else {
          expect(cs.parseAndSaveContent).toHaveBeenCalled()
        }
      }
    } finally {
      fetch.mockRestore()
    }
  })

  describe.each([
    ['Pocket Casts', 'https://pca.st/episode/f7269801-ce3f-48fc-9e57-3783fdbbe7d2'],
    ['Xiaoyuzhou', XYZ]
  ])('%s recapture of an annotated body', (_source, url) => {
    test('keeps the body, fetches nothing, and releases the bookmark as success', async () => {
      const { wf, cs, bs, uph, pod } = wirePodcast(true)
      ;(cs as any).keepsAnnotatedBody.mockResolvedValue(true)
      bs.getBookmarkById.mockResolvedValue({ id: 42, title: 'Kept', byline: 'Host', content_key: 'html/body/x.html', content_md_key: 'md/x.md' })
      bs.getBookmarkContent.mockResolvedValue('Existing notes of the kept body')
      const step = createMockStep()
      await runWorkflow(wf, { url: url }, step)

      expect((cs as any).keepsAnnotatedBody).toHaveBeenCalledWith(expect.anything(), 42)
      expect((cs as any).fetchPodcastData).not.toHaveBeenCalled()
      expect((cs as any).parseAndSavePodcast).not.toHaveBeenCalled()
      expect(cs.fetchRegular).not.toHaveBeenCalled()
      expect(cs.setCaptureStatus).toHaveBeenCalledWith(expect.anything(), 42, 'success')
      expect(cs.setCaptureStatus).not.toHaveBeenCalledWith(expect.anything(), 42, 'failed')
      expect(cs.pushBookmarkFailureAlert).not.toHaveBeenCalled()
      expect(pod.triggerAfterCrawl).not.toHaveBeenCalled()
      expect(step.do.mock.calls.map((c: any[]) => c[0])).toContain('release-cached-capture')
      expect(uph.processContentPostProcessing).toHaveBeenCalled()
    })

    test('without marks the episode is captured as usual', async () => {
      const { wf, cs } = wirePodcast(true)
      ;(cs as any).keepsAnnotatedBody.mockResolvedValue(false)
      await runWorkflow(wf, { url: url })
      expect((cs as any).fetchPodcastData).toHaveBeenCalledWith(url, expect.anything())
      expect((cs as any).parseAndSavePodcast).toHaveBeenCalled()
    })

    test('Labs off never asks', async () => {
      const { wf, cs } = wirePodcast(false)
      await runWorkflow(wf, { url: url })
      expect((cs as any).keepsAnnotatedBody).not.toHaveBeenCalled()
    })
  })
})

describe('capture claim admission', () => {
  test('duplicate claim exits without fetching, failing, or counting the import twice', async () => {
    const { wf, cs, bs, imp, uph } = wireWorkflow()
    cs.claimCapture.mockResolvedValue(false)
    await runWorkflow(wf, { importTaskId: 77 })
    expect(cs.fetchRegular).not.toHaveBeenCalled()
    expect(cs.setCaptureStatus).not.toHaveBeenCalled()
    expect(bs.updateBookmarkStatus).not.toHaveBeenCalled()
    expect(bs.updateBookmarkImportRelationStatus).not.toHaveBeenCalled()
    expect(imp.incrImportTask).not.toHaveBeenCalled()
    expect(uph.processContentPostProcessing).not.toHaveBeenCalled()
  })

  test('a normal fetch retry retains its durable claim and checks ownership again', async () => {
    const { wf, cs } = wireWorkflow()
    cs.fetchRegular
      .mockRejectedValueOnce(new Error('temporary fetch failure'))
      .mockResolvedValueOnce({ content: '<p>Recovered</p>', url: 'https://example.com/article', title: 'Recovered' })
    cs.parseAndSaveContent.mockResolvedValue(STANDARD_CRAWL_RESULT)
    const step = createMockStep()
    step.do.mockImplementation(async (name: string, optionsOrCallback: any, callback?: () => Promise<any>) => {
      const run = typeof optionsOrCallback === 'function' ? optionsOrCallback : callback!
      if (name !== 'fetch') return run()
      try {
        return await run()
      } catch {
        return run()
      }
    })
    await runWorkflow(wf, {}, step)
    expect(cs.claimCapture).toHaveBeenCalledTimes(1)
    expect(cs.ownsCapture).toHaveBeenCalledTimes(2)
    expect(cs.fetchRegular).toHaveBeenCalledTimes(2)
    expect(cs.setCaptureStatus).not.toHaveBeenCalledWith(expect.anything(), 42, 'failed')
  })
})

describe('Fork Workflow branch', () => {
  const job = {
    sourceUuid: 'source',
    sourceId: 11,
    sourceBookmarkId: 10,
    sourceRevision: '2026-01-01T00:00:00.000Z',
    destinationUuid: 'destination',
    destinationId: 21,
    revision: '2026-01-02T00:00:00.000Z',
    created: true
  }

  test.each([true, undefined])('fork admission follows committed copy only: %s', async copied => {
    const { wf, cs, bs, uph } = wireWorkflow()
    const execute = vi.fn().mockResolvedValue(copied)
    mockResolveMap.set(BookmarkForkService, { execute })
    const step = createMockStep()
    await runWorkflow(wf, { fork: job }, step)
    expect(execute).toHaveBeenCalledOnce()
    expect(cs.claimCapture).not.toHaveBeenCalled()
    expect(bs.getUserBookmark).not.toHaveBeenCalled()
    expect(cs.resolveShortLink).not.toHaveBeenCalled()
    expect(uph.processVectorMaintenance).toHaveBeenCalledTimes(copied ? 1 : 0)
    expect(step.do.mock.calls.map(call => call[0])).toEqual(copied ? ['copy-fork', 'vector-maintenance'] : ['copy-fork'])
  })

  test('keeps one admission through retry and marks only exhausted copy attempts failed', async () => {
    const { wf, cs } = wireWorkflow()
    const execute = vi.fn().mockRejectedValue(new Error('R2 unavailable'))
    const failExecution = vi.fn(async () => {})
    mockResolveMap.set(BookmarkForkService, { execute, failExecution })
    const step = {
      do: async (_name: string, options: any, callback?: any) => {
        if (typeof options === 'function') return options()
        let error
        for (let attempt = 0; attempt <= options.retries.limit; attempt++) {
          try {
            return await callback()
          } catch (caught) {
            error = caught
          }
        }
        throw error
      }
    }
    await expect(runWorkflow(wf, { fork: job }, step)).rejects.toThrow('R2 unavailable')
    expect(execute).toHaveBeenCalledTimes(3)
    expect(failExecution).toHaveBeenCalledWith(42, job)
    expect(cs.setCaptureStatus).not.toHaveBeenCalled()
  })
})

describe('CrawlWorkflow Zhihu partial capture', () => {
  function retryingStep() {
    return {
      ...createMockStep(),
      do: vi.fn(async (...args: any[]) => {
        const callback = args[args.length - 1]
        const options = args.length === 3 ? args[1] : {}
        for (let attempt = 0; ; attempt++) {
          try {
            return await callback()
          } catch (error) {
            if (error instanceof Error && error.name === 'NonRetryableError') throw error
            if (attempt >= (options.retries?.limit ?? 0)) throw error
          }
        }
      })
    }
  }

  async function withProvider(failingParts: string[], scenario: (fetchMock: ReturnType<typeof vi.fn>) => Promise<void>) {
    vi.useFakeTimers()
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const fetchMock = vi.fn(async (input: string | URL | Request) => {
      const url = String(input)
      if (failingParts.some(part => url.includes(part))) {
        return new Response(JSON.stringify({ detail: { code: 400, request_id: 'upstream-request', message: 'Request failed. Please retry.' } }), { status: 400 })
      }
      const data = url.includes('fetch_question_answers')
        ? {
            data: [{ target: { id: '90071992547409931', content: '<p>Surviving answer body</p>', question: { title: 'Question from answer' }, author: { name: 'Answer author' } } }]
          }
        : { title: 'Question from detail', detail: '<p>Surviving question description</p>' }
      return new Response(JSON.stringify({ code: 200, data }), { status: 200 })
    })
    vi.stubGlobal('fetch', fetchMock)
    try {
      await scenario(fetchMock)
    } finally {
      warning.mockRestore()
      vi.unstubAllGlobals()
      vi.useRealTimers()
    }
  }

  test.each([
    ['fetch_question_detail', 'Surviving answer body', 'Surviving question description'],
    ['fetch_question_answers', 'Surviving question description', 'Surviving answer body']
  ])('saves the surviving part when %s exhausts retries', async (failedPart, included, omitted) => {
    await withProvider([failedPart], async fetchMock => {
      const { wf, cs, bs } = wireWorkflow()
      cs.fetchZhihuData.mockImplementation(fetchZhihuByUrl)
      cs.parseAndSaveZhihu.mockResolvedValue(STANDARD_CRAWL_RESULT)
      const result = runWorkflow(wf, { url: 'https://www.zhihu.com/question/123' }, retryingStep()).catch(error => error)
      await vi.runAllTimersAsync()
      expect(await result).not.toBeInstanceOf(Error)
      expect(cs.fetchZhihuData).toHaveBeenCalledTimes(1)
      expect(fetchMock).toHaveBeenCalledTimes(5)
      expect(fetchMock.mock.calls.filter(([url]) => String(url).includes(failedPart))).toHaveLength(4)
      expect(cs.parseAndSaveZhihu).toHaveBeenCalledTimes(1)
      const parseArguments = JSON.stringify(cs.parseAndSaveZhihu.mock.calls[0])
      expect(parseArguments).toContain(included)
      expect(parseArguments).not.toContain(omitted)
      expect(cs.parseAndSaveContent).not.toHaveBeenCalled()
      expect(bs.updateBookmarkStatus.mock.calls.some(([, status]) => status === 'failed')).toBe(false)
    })
  })

  test('exhausted Zhihu parts terminate fetch without replaying the whole capture', async () => {
    await withProvider(['fetch_question_detail', 'fetch_question_answers'], async fetchMock => {
      const { wf, cs, bs, imp } = wireWorkflow()
      cs.fetchZhihuData.mockImplementation(fetchZhihuByUrl)
      const result = runWorkflow(wf, { url: 'https://www.zhihu.com/question/123', importTaskId: 7 }, retryingStep()).catch(error => error)
      await vi.runAllTimersAsync()
      const error = await result
      expect(error).toMatchObject({ name: 'NonRetryableError' })
      expect(error.message).toContain('zhihu_capture_unavailable:')
      expect(error).not.toBeInstanceOf(ZhihuCaptureUnavailableError)
      expect(cs.fetchZhihuData).toHaveBeenCalledTimes(1)
      expect(fetchMock).toHaveBeenCalledTimes(8)
      expect(cs.parseAndSaveZhihu).not.toHaveBeenCalled()
      expect(bs.updateBookmarkStatus).toHaveBeenCalledWith(42, 'failed')
      expect(cs.pushBookmarkFailureAlert).toHaveBeenCalledWith(
        1,
        'workflow_fetch.exhausted',
        expect.objectContaining({
          bookmark_id: 42,
          error: expect.stringContaining('zhihu_capture_unavailable:')
        })
      )
      expect(bs.updateBookmarkImportRelationStatus).toHaveBeenCalledWith(1, 42, 7, 2)
      expect(imp.incrImportTask).toHaveBeenCalledWith(expect.anything(), 1, 7, 0, 1)
    })
  })

  test('unexpected Zhihu errors retain the existing workflow retry policy', async () => {
    const { wf, cs } = wireWorkflow()
    const unexpected = new Error('Unexpected adapter bug')
    cs.fetchZhihuData.mockRejectedValue(unexpected)
    await expect(runWorkflow(wf, { url: 'https://www.zhihu.com/question/123' }, retryingStep())).rejects.toBe(unexpected)
    expect(cs.fetchZhihuData).toHaveBeenCalledTimes(3)
    expect(cs.parseAndSaveZhihu).not.toHaveBeenCalled()
  })

  test('a terminal parsing failure does not replay the successful partial fetch', async () => {
    await withProvider(['fetch_question_detail'], async fetchMock => {
      const { wf, cs } = wireWorkflow()
      cs.fetchZhihuData.mockImplementation(fetchZhihuByUrl)
      cs.parseAndSaveZhihu.mockRejectedValue(new Error('Temporary storage failure'))
      const result = runWorkflow(wf, { url: 'https://www.zhihu.com/question/123' }, retryingStep()).catch(error => error)
      await vi.runAllTimersAsync()
      expect(await result).toMatchObject({ name: 'NonRetryableError', message: 'parse_failed:Temporary storage failure' })
      expect(cs.parseAndSaveZhihu).toHaveBeenCalledTimes(1)
      expect(cs.fetchZhihuData).toHaveBeenCalledTimes(1)
      expect(fetchMock).toHaveBeenCalledTimes(5)
      expect(cs.setCaptureStatus).toHaveBeenCalledWith(expect.anything(), expect.anything(), 'failed')
    })
  })
})

describe('CrawlWorkflow publisher publication time', () => {
  const YT = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
  const original = '2013-08-15T00:00:00.000Z'

  function wirePublished(publisherIds: string) {
    const w = wireWorkflow()
    mockResolveMap.set(YoutubeArticleService, { triggerAfterCrawl: vi.fn().mockResolvedValue(undefined) })
    mockResolveMap.set(SlaxAlertBotClient, { crawl: { pushMessage: vi.fn().mockResolvedValue(undefined) } })
    ;(w.env as any).PUBLISHER_USER_IDS = publisherIds
    ;(w.bs as any).updateBookmarkModerationResult = vi.fn().mockResolvedValue(true)
    ;(w.bs as any).applyPublisherPublishedAt = vi.fn().mockResolvedValue(true)
    ;(w.cs as any).fetchYoutubeData = vi.fn().mockResolvedValue({ videoId: 'dQw4w9WgXcQ', title: 'Old talk', cues: [] })
    ;(w.cs as any).parseAndSaveYoutube = vi.fn().mockResolvedValue({ ...STANDARD_CRAWL_RESULT, title: 'Old talk', publishedRevision: '2026-11-18T00:00:00.000Z' })
    return w
  }

  test('applies the publisher time after the capture is published and before moderation', async () => {
    const { wf, bs } = wirePublished('1')
    const step = createMockStep()
    await runWorkflow(wf, { url: YT, publishedAt: original }, step)
    expect((bs as any).applyPublisherPublishedAt).toHaveBeenCalledExactlyOnceWith(expect.anything(), 42, 1, new Date(original))
    const names = step.do.mock.calls.map((c: any[]) => c[0])
    expect(names.indexOf('publisher-published-at')).toBeGreaterThan(-1)
    expect(names.indexOf('publisher-published-at')).toBeLessThan(names.indexOf('content-moderation'))
  })

  test.each([
    ['an ordinary user', '9', original],
    ['a publisher without a time', '1', undefined],
    ['a publisher with an unzoned time', '1', '2013-08-15']
  ])('leaves the derived time alone for %s', async (_name, ids, publishedAt) => {
    const { wf, bs } = wirePublished(ids)
    const step = createMockStep()
    await runWorkflow(wf, { url: YT, ...(publishedAt ? { publishedAt } : {}) }, step)
    expect((bs as any).applyPublisherPublishedAt).not.toHaveBeenCalled()
    expect(step.do.mock.calls.map((c: any[]) => c[0])).not.toContain('publisher-published-at')
  })

  test('a failed time step does not stop moderation or post-processing', async () => {
    const { wf, bs, uph } = wirePublished('1')
    ;(bs as any).applyPublisherPublishedAt.mockRejectedValue(new Error('db unavailable'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      await runWorkflow(wf, { url: YT, publishedAt: original })
      expect(uph.processContentPostProcessing).toHaveBeenCalled()
    } finally {
      log.mockRestore()
    }
  })
})
