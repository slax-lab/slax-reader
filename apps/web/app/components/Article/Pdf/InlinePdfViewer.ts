import type { PDFDocumentProxy } from 'pdfjs-dist/types/src/display/api'
import type { EventBus } from 'pdfjs-dist/types/web/event_utils'
import type { PDFPageView, PDFPageViewOptions } from 'pdfjs-dist/types/web/pdf_page_view'

const PDF_TO_CSS = 96 / 72
// PDF.js can keep the previous canvas while drawing its replacement.
const WINDOW_SIZE = 5

/** Index page heights, but only create upstream page views near the viewport. */
export class InlinePdfViewer {
  pdfDocument: PDFDocumentProxy | null = null
  private views = new Map<number, PDFPageView>()
  private before = document.createElement('div')
  private after = document.createElement('div')
  private heights: number[] = []
  private measured = new Set<number>()
  private offsets: number[] = []
  private makeView?: (number: number, slot: HTMLDivElement) => PDFPageView
  private failed = new Set<number>()
  private painted = new Set<number>()
  private frame = 0
  private drawing?: PDFPageView
  private generation = 0
  private page = 1
  private scale = 1
  private gap = 0
  private ready = false

  constructor(private options: {
    element: HTMLDivElement
    eventBus: EventBus
    PageView: new (options: PDFPageViewOptions) => PDFPageView
    maxCanvasPixels: number
    pageColors: { background: string; foreground: string }
  }) {
    window.addEventListener('scroll', this.schedule, { passive: true })
    window.addEventListener('resize', this.schedule, { passive: true })
  }

  getPageView(index: number) { return this.views.get(index + 1) }
  get currentPageNumber() { return this.page }
  set currentPageNumber(number: number) {
    if (!Number.isInteger(number) || number < 1 || number > this.heights.length) return
    this.mount(number)
    this.setPage(number)
    this.views.get(number)?.div.parentElement?.scrollIntoView({ block: 'start', inline: 'nearest' })
    this.schedule()
  }
  get currentScale() { return this.scale }
  set currentScale(value: number) { this.setScale(value) }
  set currentScaleValue(value: string) {
    const view = this.views.get(this.page)
    if (value === 'page-width' && view) this.setScale(this.options.element.clientWidth * this.scale / view.viewport.width)
  }

  async setDocument(doc: PDFDocumentProxy | null, sizes?: [number, number, number][]) {
    const generation = ++this.generation
    cancelAnimationFrame(this.frame); this.frame = 0
    for (const view of this.views.values()) view.destroy()
    this.views.clear(); this.failed.clear(); this.painted.clear(); this.measured.clear()
    this.makeView = undefined; this.drawing = undefined; this.ready = false
    this.heights = []; this.offsets = []
    this.options.element.replaceChildren()
    this.pdfDocument = doc
    if (!doc) return
    const first = await doc.getPage(1)
    if (generation !== this.generation) return
    this.page = 1; this.scale = 1
    const viewport = first.getViewport({ scale: PDF_TO_CSS })
    const optionalContentConfigPromise = doc.getOptionalContentConfig()
    this.heights = Array(doc.numPages).fill(viewport.height)
    this.measured.add(1)
    if (sizes) this.setPageSizes(sizes)
    this.makeView = (id, container) => new this.options.PageView({
      container, id, eventBus: this.options.eventBus,
      defaultViewport: viewport.clone({ scale: this.scale * PDF_TO_CSS }), scale: this.scale, optionalContentConfigPromise,
      maxCanvasPixels: this.options.maxCanvasPixels, maxCanvasDim: 4096,
      annotationMode: 0, textLayerMode: 1, enableDetailCanvas: false,
      enableSelectionRendering: false, enableAutoLinking: false, pageColors: this.options.pageColors
    })
    this.options.element.appendChild(this.before)
    this.options.element.appendChild(this.after)
    this.index()
    this.mount(1)
    this.views.get(1)!.setPdfPage(first)
    this.options.eventBus.dispatch('pagesinit', { source: this })
    this.schedule()
  }

  // Pending uploads can finish extraction while the document is already open.
  setPageSizes(sizes: [number, number, number][]) {
    this.reflow(() => {
      for (let i = 0; i < Math.min(this.heights.length, sizes.length); i++) {
        const height = sizes[i]?.[1]
        if (height && Number.isFinite(height) && height > 0 && !this.measured.has(i + 1)) this.heights[i] = height * PDF_TO_CSS
      }
    })
  }

  private index() {
    this.offsets = [0]
    for (const height of this.heights) this.offsets.push(this.offsets.at(-1)! + Math.ceil(height * this.scale) + this.gap)
  }

  private pageAt(y: number) {
    let lo = 1, hi = this.heights.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (this.offsets[mid]! <= y) lo = mid + 1
      else hi = mid
    }
    return lo
  }

  private mount(target: number) {
    const roomForPrevious = this.offsets[Math.min(target + WINDOW_SIZE - 2, this.heights.length)]! - this.offsets[target]! > window.innerHeight
    const start = Math.max(1, Math.min(target - Number(roomForPrevious), this.heights.length - WINDOW_SIZE + 1))
    const end = Math.min(this.heights.length, start + WINDOW_SIZE - 1)
    for (const [number, view] of this.views) {
      if (number >= start && number <= end) continue
      if (this.drawing === view) this.drawing = undefined
      view.destroy(); view.div.parentElement?.remove()
      this.views.delete(number); this.painted.delete(number); this.failed.delete(number)
    }
    let next = this.after
    for (let n = end; n >= start; n--) {
      const view = this.views.get(n)
      if (view) next = view.div.parentElement as HTMLDivElement
      else {
        const slot = document.createElement('div')
        slot.className = 'pdf-page-slot'
        slot.dataset.pageNumber = String(n)
        this.options.element.insertBefore(slot, next)
        this.views.set(n, this.makeView!(n, slot))
        next = slot
      }
      next.style.height = Math.ceil(this.heights[n - 1]! * this.scale) + 'px'
      next.style.marginBottom = this.gap + 'px'
    }
    this.before.style.height = this.offsets[start - 1]! + 'px'
    this.after.style.height = (this.offsets.at(-1)! - this.offsets[end]!) + 'px'
  }

  private setPage(number: number) {
    if (this.page === number) return
    this.page = number
    this.options.eventBus.dispatch('pagechanging', { source: this, pageNumber: number })
  }

  setPageColors(colors: { background: string; foreground: string }) {
    if (colors.background === this.options.pageColors.background && colors.foreground === this.options.pageColors.foreground) return
    Object.assign(this.options.pageColors, colors)
    this.failed.clear(); this.painted.clear()
    for (const view of this.views.values()) {
      view.div.parentElement?.style.setProperty('--page-bg-color', colors.background)
      view.destroy()
    }
    this.schedule()
  }

  setSpacing(spaced: boolean) {
    const gap = spaced ? 20 : 0
    if (this.gap !== gap) this.reflow(() => { this.gap = gap })
  }

  private reflow(change: () => void) {
    const anchor = this.views.get(this.page)
    const before = anchor?.div.getBoundingClientRect()
    change()
    if (!anchor) return
    this.index()
    this.mount(this.page)
    if (before && before.bottom > 0 && before.top < window.innerHeight && before.height) {
      const after = anchor.div.getBoundingClientRect()
      window.scrollBy(0, after.top - before.top / before.height * after.height)
    }
    this.schedule()
  }

  private setScale(value: number) {
    const scale = Math.min(3, Math.max(0.25, value))
    if (!this.views.size || Math.abs(scale - this.scale) < 0.001) return
    this.reflow(() => {
      this.scale = scale; this.failed.clear()
      // update preserves the old canvas while PDF.js draws the new resolution.
      for (const view of this.views.values()) view.update({ scale })
    })
    this.options.eventBus.dispatch('scalechanging', { source: this, scale })
  }

  private schedule = () => {
    if (!this.frame) this.frame = requestAnimationFrame(() => { this.frame = 0; this.update() })
  }

  private update() {
    if (!this.heights.length) return
    const top = this.options.element.getBoundingClientRect().top
    const header = window.innerWidth <= 768 ? 64 : 68
    const first = this.pageAt(header - top)
    this.mount(first)
    const candidates = Array.from(this.views, ([number, view]) => {
      const y = top + this.offsets[number - 1]!
      const bottom = top + this.offsets[number]! - this.gap
      const visible = Math.max(0, Math.min(bottom, window.innerHeight) - Math.max(y, header))
      return { number, view, visible, distance: Math.max(0, header - bottom, y - window.innerHeight) }
    }).sort((a, b) => b.visible - a.visible || a.distance - b.distance || a.number - b.number)
    const current = candidates[0]!
    if (current.visible) {
      this.setPage(current.number)
      if (this.failed.has(current.number)) {
        this.options.eventBus.dispatch('pageerror', { source: this, pageNumber: current.number })
        return
      }
      if (!this.ready && this.painted.has(current.number)) {
        this.ready = true
        this.options.eventBus.dispatch('visiblepaint', { source: this, pageNumber: current.number })
      }
    }
    if (this.drawing) return
    const pending = candidates.find(c => c.distance < 800 && !this.failed.has(c.number) && c.view.renderingState === 0)
    if (pending) void this.render(pending.number, pending.view)
  }

  private async render(number: number, view: PDFPageView) {
    this.drawing = view
    const generation = this.generation
    try {
      if (!view.pdfPage) {
        const page = await this.pdfDocument!.getPage(number)
        if (this.views.get(number) !== view) return
        this.measured.add(number)
        const height = page.getViewport({ scale: PDF_TO_CSS }).height
        if (height !== this.heights[number - 1]) {
          this.reflow(() => { this.heights[number - 1] = height; view.setPdfPage(page) })
        } else view.setPdfPage(page)
      }
      if (this.views.get(number) !== view) return
      await view.draw()
      if (this.views.get(number) === view && view.renderingState === 3) this.painted.add(number)
    } catch (error) {
      if ((error as Error).name !== 'RenderingCancelledException' && this.views.get(number) === view) this.failed.add(number)
    } finally {
      if (this.drawing === view) this.drawing = undefined
      if (generation === this.generation) this.schedule()
    }
  }

  destroy() {
    void this.setDocument(null)
    window.removeEventListener('scroll', this.schedule)
    window.removeEventListener('resize', this.schedule)
  }
}
