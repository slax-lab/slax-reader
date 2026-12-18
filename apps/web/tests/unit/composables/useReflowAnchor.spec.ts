import { defineComponent, h, nextTick, ref } from 'vue'

import { mount } from '@vue/test-utils'
import { captureProseAnchor, createReflowAnchor, selectProseBlocks, WIDTH_SETTLE_MS } from '~~/app/composables/useReflowAnchor'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// A page model: the anchored text sits at `textY` in the document; rewrapping moves it.
function page(start = 5000) {
  const state = { y: start, textY: start + 66, writes: [] as number[] }
  const env = {
    scrollY: () => state.y,
    scrollBy: (delta: number) => {
      state.writes.push(delta)
      // Browsers report fractional offsets after a write.
      state.y = Math.round((state.y + delta) * 2) / 2 + 0.3
    },
    capture: () => ({ top: state.textY - state.y }),
    offset: () => state.textY - state.y,
    initialOffset: (anchor: { top: number }) => anchor.top,
    setTimer: (callback: () => void, ms: number) => setTimeout(callback, ms),
    clearTimer: (id: unknown) => clearTimeout(id as number)
  }
  const anchor = createReflowAnchor(env)
  anchor.onResize(772)
  return { state, anchor, screenTop: () => state.textY - state.y }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.clearAllTimers()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('reflow anchor', () => {
  it('keeps the reading line in place on every frame of a width change', () => {
    const { state, anchor, screenTop } = page()
    const before = screenTop()
    for (const width of [760, 740, 720, 712]) {
      state.textY += 40 // narrower column: more lines above the reading line
      anchor.onResize(width)
      expect(Math.abs(screenTop() - before)).toBeLessThanOrEqual(1)
    }
  })

  it('ignores height-only changes', () => {
    const { state, anchor } = page()
    state.textY += 300
    anchor.onResize(772)
    expect(state.writes).toEqual([])
  })

  it('keeps the article at the very top', () => {
    const { state, anchor } = page(0)
    state.textY += 200
    anchor.onResize(700)
    expect(state.writes).toEqual([])
    expect(state.y).toBe(0)
  })

  it('treats the sub-pixel rounding of its own writes as its own', () => {
    const { state, anchor } = page()
    state.textY += 40
    anchor.onResize(760)
    state.textY += 40
    anchor.onResize(740)
    expect(state.writes).toHaveLength(2)
  })

  it('yields to a scroll by another writer during a width change and holds the new position', () => {
    const { state, anchor, screenTop } = page()
    state.textY += 40
    anchor.onResize(760)
    // A navigation jumps to a passage while the column is still narrowing.
    state.y = 9000
    state.textY = 9066
    state.textY += 40
    anchor.onResize(740)
    expect(state.writes).toHaveLength(1)
    expect(state.y).toBe(9000)
    const reached = screenTop()
    state.textY += 40
    anchor.onResize(720)
    expect(Math.abs(screenTop() - reached)).toBeLessThanOrEqual(1)
    expect(state.y).toBeGreaterThan(9000)
  })

  it('never writes while another writer keeps moving the page', () => {
    const { state, anchor } = page()
    for (const width of [760, 740, 720, 712]) {
      state.y += 120 // a smooth scroll in progress
      state.textY += 40
      anchor.onResize(width)
    }
    expect(state.writes).toEqual([])
  })

  it('refreshes from scrolls between width changes', () => {
    const { state, anchor, screenTop } = page()
    state.y = 7000
    state.textY = 7100
    anchor.onScroll()
    const before = screenTop()
    state.textY += 50
    anchor.onResize(700)
    expect(Math.abs(screenTop() - before)).toBeLessThanOrEqual(1)
  })

  it('starts clean after dispose', () => {
    const { state, anchor } = page()
    anchor.onResize(700)
    anchor.dispose()
    expect(anchor.isChanging()).toBe(false)
    anchor.onResize(700)
    state.textY += 40
    anchor.onResize(680)
    expect(state.writes).toHaveLength(1)
  })

  it('ends the change after the settle interval', () => {
    const { anchor } = page()
    anchor.onResize(700)
    expect(anchor.isChanging()).toBe(true)
    vi.advanceTimersByTime(WIDTH_SETTLE_MS)
    expect(anchor.isChanging()).toBe(false)
  })
})

describe('useReflowAnchor', () => {
  it('observes only an existing prose element', async () => {
    const observe = vi.fn()
    vi.stubGlobal('ResizeObserver', class { observe = observe; disconnect = vi.fn() })
    const { useReflowAnchor } = await import('~~/app/composables/useReflowAnchor')
    const Host = defineComponent({
      props: { pdf: Boolean },
      setup(props) {
        const prose = ref<HTMLElement>()
        useReflowAnchor(prose)
        return () => (props.pdf ? h('section') : h('div', { ref: prose, class: 'html-text' }))
      }
    })
    const pdf = mount(Host, { props: { pdf: true } })
    await nextTick()
    expect(observe).not.toHaveBeenCalled()
    pdf.unmount()
    const html = mount(Host)
    await nextTick()
    expect(observe).toHaveBeenCalledTimes(1)
    html.unmount()
    vi.unstubAllGlobals()
  })
})

describe('prose blocks without :has()', () => {
  const fixture = `<div id="wrapper"><p id="p1">First paragraph</p><div id="nested"><span>Nested leaf</span></div></div><div id="leaf">Leaf text</div><figure id="figure"><img id="image" alt=""><figcaption>Caption</figcaption></figure><table><tbody><tr><td id="cell">Cell</td></tr></tbody></table><ul><li id="list">List item</li></ul><iframe id="frame"></iframe><video id="video"></video>`

  function mountProse() {
    const prose = document.createElement('div')
    prose.id = 'prose'
    prose.innerHTML = fixture
    document.body.appendChild(prose)
    vi.spyOn(prose, 'querySelectorAll').mockImplementation((selector: string) => {
      if (selector.includes(':has(')) throw new SyntaxError('This browser does not support :has()')
      return Element.prototype.querySelectorAll.call(prose, selector)
    })
    return prose
  }

  afterEach(() => {
    document.querySelector('#prose')?.remove()
    vi.restoreAllMocks()
  })

  it('keeps leaf and nested block selection equivalent without :has()', () => {
    const prose = mountProse()
    expect(selectProseBlocks(prose).map(element => element.id)).toEqual(['p1', 'nested', 'leaf', 'figure', 'cell', 'list'])
    expect(selectProseBlocks(prose, true).map(element => element.id)).toEqual(['p1', 'nested', 'leaf', 'figure', 'image', 'cell', 'list', 'frame', 'video'])
  })

  it('captures an image block at the reading line without caret or :has() support', () => {
    const prose = mountProse()
    vi.spyOn(prose, 'getBoundingClientRect').mockReturnValue({ top: 0, bottom: 1000, left: 0, right: 400, width: 400, height: 1000 } as DOMRect)
    vi.spyOn(prose.querySelector('#image')!, 'getBoundingClientRect').mockReturnValue({ top: 80, bottom: 220, left: 0, right: 400, width: 400, height: 140 } as DOMRect)
    expect(captureProseAnchor(prose, 100)).toMatchObject({ kind: 'block', element: prose.querySelector('#image'), fraction: (100 - 80) / 140, top: 100 })
  })
})
