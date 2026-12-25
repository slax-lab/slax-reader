// @vitest-environment happy-dom
import { InlinePdfViewer } from '../../../../app/components/Article/Pdf/InlinePdfViewer'
import { placeSelectionMenu } from '../../../../app/components/Article/Pdf/selectionPosition'
import type { PDFDocumentProxy } from 'pdfjs-dist/types/src/display/api'
import type { EventBus } from 'pdfjs-dist/types/web/event_utils'
import type { PDFPageView, PDFPageViewOptions } from 'pdfjs-dist/types/web/pdf_page_view'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('inline PDF reading', () => {
  let scrollY = 0
  let pageCount = 30
  let element: HTMLDivElement
  let viewer: InlinePdfViewer
  let events: ReturnType<typeof vi.fn>

  class PageView {
    id: number
    div = document.createElement('div')
    viewport: { width: number; height: number }
    pdfPage?: unknown
    scale = 1
    renderingState = 0
    constructor(options: PDFPageViewOptions) {
      this.id = options.id
      this.viewport = { width: options.defaultViewport.width, height: options.defaultViewport.height }
      this.div.className = 'page'
      this.div.dataset.pageNumber = String(this.id)
      this.div.getBoundingClientRect = () => {
        const top = 200 + (this.id - 1) * this.viewport.height - scrollY
        return { left: 0, top, right: this.viewport.width, bottom: top + this.viewport.height, width: this.viewport.width, height: this.viewport.height } as DOMRect
      }
      options.container!.appendChild(this.div)
    }
    setPdfPage(page: unknown) { this.pdfPage = page }
    async draw() {
      this.renderingState = 3
      this.div.appendChild(document.createElement('canvas'))
      const text = document.createElement('div'); text.className = 'textLayer'; text.textContent = `Page ${this.id}`
      this.div.appendChild(text)
    }
    reset() { this.renderingState = 0; this.div.replaceChildren() }
    destroy() { this.reset() }
    update({ scale }: { scale: number }) { this.scale = scale; this.viewport = { width: 600 * scale, height: 900 * scale } }
  }

  const pdf = (numPages = 30) => (pageCount = numPages, { numPages, getPage: vi.fn(async () => ({ getViewport: ({ scale }: { scale: number }) => ({ width: 450 * scale, height: 675 * scale, clone() { return { ...this } } }) })), getOptionalContentConfig: () => Promise.resolve({}) }) as unknown as PDFDocumentProxy
  const settle = async () => { await vi.advanceTimersByTimeAsync(32) }

  beforeEach(() => {
    vi.useFakeTimers(); scrollY = 0; pageCount = 30
    vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(function (this: HTMLElement) {
      const page = Number(this.dataset.pageNumber || this.querySelector<HTMLElement>('.page')?.dataset.pageNumber || 1)
      scrollY = 200 + (page - 1) * 900 - 68
    })
    vi.spyOn(window, 'scrollBy').mockImplementation((_x, y) => { scrollY += Number(y) })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 })
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 })
    element = document.createElement('div'); document.body.appendChild(element)
    Object.defineProperty(element, 'clientWidth', { value: 600, configurable: true })
    element.getBoundingClientRect = () => ({
      left: 0, top: 200 - scrollY, right: 600, bottom: 200 + pageCount * 900 - scrollY,
      width: 600, height: pageCount * 900
    } as DOMRect)
    events = vi.fn()
    viewer = new InlinePdfViewer({ element, eventBus: { dispatch: events } as unknown as EventBus, PageView: PageView as unknown as new (options: PDFPageViewOptions) => PDFPageView, maxCanvasPixels: 2_000_000, pageColors: { background: '#faf8f2', foreground: '#1a1814' } })
  })
  afterEach(() => { viewer.destroy(); element.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers() })

  it('bounds mounted views and restores the target after a 500-page jump', async () => {
    const document = pdf(500)
    await viewer.setDocument(document); await settle()
    expect(element.querySelector('.page canvas')).not.toBeNull()
    expect(element.querySelectorAll('.page').length).toBeLessThanOrEqual(6)
    viewer.currentPageNumber = 500; await settle()
    expect(viewer.currentPageNumber).toBe(500)
    expect(viewer.getPageView(0)).toBeUndefined()
    expect(viewer.getPageView(499)?.div.querySelector('.textLayer')?.textContent).toBe('Page 500')
    expect(element.querySelectorAll('.page').length).toBeLessThanOrEqual(6)
    expect(vi.mocked(document.getPage).mock.calls.length).toBeLessThan(20)
    viewer.currentPageNumber = 1; await settle()
    expect(viewer.getPageView(0)?.div.querySelectorAll('canvas')).toHaveLength(1)
    expect(viewer.getPageView(499)).toBeUndefined()
  })

  it('signals a visible paint only after the page has drawn', async () => {
    let complete!: () => void
    const draw = PageView.prototype.draw
    vi.spyOn(PageView.prototype, 'draw').mockImplementationOnce(async function (this: PageView) {
      await new Promise<void>(resolve => { complete = resolve })
      await draw.call(this)
    })
    await viewer.setDocument(pdf()); await settle()
    expect(events.mock.calls.some(([name]) => name === 'visiblepaint')).toBe(false)
    complete(); await settle()
    expect(events.mock.calls.some(([name]) => name === 'visiblepaint')).toBe(true)
  })

  it('ignores a paint outside the viewport until the page scrolls into view', async () => {
    scrollY = -700
    await viewer.setDocument(pdf()); await settle()
    expect(element.querySelector('canvas')).not.toBeNull()
    expect(events.mock.calls.some(([name]) => name === 'visiblepaint')).toBe(false)
    scrollY = 0
    window.dispatchEvent(new Event('scroll')); await settle()
    expect(events.mock.calls.filter(([name]) => name === 'visiblepaint')).toHaveLength(1)
  })

  it('reports a failed visible page and can retry with a fresh document', async () => {
    vi.spyOn(PageView.prototype, 'draw').mockRejectedValueOnce(new Error('Render failed'))
    await viewer.setDocument(pdf()); await settle()
    expect(events.mock.calls.some(([name]) => name === 'pageerror')).toBe(true)
    expect(events.mock.calls.some(([name]) => name === 'visiblepaint')).toBe(false)
    await viewer.setDocument(pdf()); await settle()
    expect(events.mock.calls.some(([name]) => name === 'visiblepaint')).toBe(true)
    expect(element.querySelector('.page[data-page-number="1"] canvas')).not.toBeNull()
    expect(element.querySelectorAll('.page canvas').length).toBeLessThanOrEqual(6)
  })

  it('reports the painted page number for the visible target', async () => {
    await viewer.setDocument(pdf(500), [[450, 675, 0], [400, 700, 0]])
    viewer.currentPageNumber = 500; await settle()
    expect(events.mock.calls.some(([name, detail]) => name === 'visiblepaint' && detail.pageNumber === 500)).toBe(true)
  })

  it('bounds live canvases even when zoom exposes many nearby pages', async () => {
    await viewer.setDocument(pdf())
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 3200 })
    viewer.currentScale = 0.25; await settle()
    expect(element.querySelectorAll('canvas').length).toBeGreaterThan(0)
    expect(element.querySelectorAll('canvas').length).toBeLessThanOrEqual(6)
  })

  it('uses saved page heights and updates spacing without mounting the whole document', async () => {
    await viewer.setDocument(pdf(500), [[450, 675, 0], [300, 300, 0]])
    const slot = element.querySelector<HTMLElement>('.pdf-page-slot[data-page-number="2"]')!
    expect(slot.style.height).toBe('400px')
    viewer.setPageSizes([[1, 1, 0], [450, 375, 90]])
    expect(slot.style.height).toBe('500px')
    expect(element.querySelector<HTMLElement>('[data-page-number="1"]')!.style.height).toBe('900px')
    viewer.setSpacing(true)
    expect(slot.style.marginBottom).toBe('20px')
    viewer.setSpacing(false)
    expect(slot.style.marginBottom).toBe('0px')
    expect(element.querySelectorAll('.page').length).toBeLessThanOrEqual(6)
  })

  it('keeps the current passage position when fitting a changed content width', async () => {
    await viewer.setDocument(pdf()); viewer.currentPageNumber = 5; await settle()
    scrollY += 200
    const before = viewer.getPageView(4)!.div.getBoundingClientRect()
    Object.defineProperty(element, 'clientWidth', { value: 420, configurable: true })
    viewer.currentScaleValue = 'page-width'
    const after = viewer.getPageView(4)!.div.getBoundingClientRect()
    expect(after.top / after.height).toBeCloseTo(before.top / before.height)
    expect(viewer.currentScale).toBe(0.7)
    await settle()
    expect(viewer.getPageView(4)!.div.querySelectorAll('canvas')).toHaveLength(1)
  })

  it('redraws the themed paper without moving the passage and restores original colors', async () => {
    await viewer.setDocument(pdf()); await settle()
    const position = viewer.getPageView(0)!.div.getBoundingClientRect().top
    viewer.setPageColors({ background: '#141210', foreground: '#e8e2d8' }); await settle()
    expect(viewer.getPageView(0)!.div.parentElement!.style.getPropertyValue('--page-bg-color')).toBe('#141210')
    expect(viewer.getPageView(0)!.div.getBoundingClientRect().top).toBe(position)
    expect(viewer.getPageView(0)!.div.querySelectorAll('canvas')).toHaveLength(1)
    viewer.setPageColors({ background: '#ffffff', foreground: '#000000' }); await settle()
    expect(viewer.getPageView(0)!.div.parentElement!.style.getPropertyValue('--page-bg-color')).toBe('#ffffff')
  })

  it('does not attach a pending page after the reader is disposed', async () => {
    const document = pdf()
    let resolvePage!: (value: unknown) => void
    vi.mocked(document.getPage).mockImplementationOnce(() => new Promise(resolve => { resolvePage = resolve }) as never)
    const loading = viewer.setDocument(document)
    viewer.destroy()
    resolvePage({ getViewport: ({ scale }: { scale: number }) => ({ width: 450 * scale, height: 675 * scale, clone() { return { ...this } } }) })
    await loading; await settle()
    expect(element.children).toHaveLength(0)
  })
})

describe('PDF selection action placement', () => {
  const menu = { width: 250, height: 52 }
  const viewport = { left: 12, top: 64, width: 296, height: 620 }
  it('stays close to a mouse release in the middle of a page', () => {
    expect(placeSelectionMenu({ x: 180, y: 350 }, menu, viewport)).toEqual({ x: 58, y: 286 })
  })
  it.each([{ x: 0, y: 0 }, { x: 320, y: 0 }, { x: 0, y: 800 }, { x: 320, y: 800 }])('clamps narrow-screen edge selections to the usable viewport: %o', anchor => {
    const position = placeSelectionMenu(anchor, menu, viewport)
    expect(position.x).toBeGreaterThanOrEqual(12)
    expect(position.x + menu.width).toBeLessThanOrEqual(308)
    expect(position.y).toBeGreaterThanOrEqual(64)
    expect(position.y + menu.height).toBeLessThanOrEqual(684)
  })
  it('places actions below a selection near the fixed header', () => {
    expect(placeSelectionMenu({ x: 100, y: 80 }, menu, viewport).y).toBe(92)
  })
  it('uses the keyboard visual viewport offset and reduced height', () => {
    const position = placeSelectionMenu({ x: 380, y: 590 }, menu, { left: 24, top: 220, width: 366, height: 280 })
    expect(position.x + menu.width).toBeLessThanOrEqual(390)
    expect(position.y + menu.height).toBeLessThanOrEqual(500)
  })
})
