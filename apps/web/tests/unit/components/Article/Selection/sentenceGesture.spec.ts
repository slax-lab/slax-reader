import { bindSentenceGesture } from '~~/app/components/Article/Selection/sentenceGesture'
import { takeSentenceHint } from '~~/app/components/Article/Selection/sentenceHint'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('visible reader sentence gestures', () => {
  let surface: HTMLElement
  let root: HTMLElement
  let stop: () => void
  let hit: Node
  const preview = () => document.querySelectorAll('.slax-sentence-preview > div')
  const mouse = (type: string, target: Element, altKey = true) => {
    const event = new MouseEvent(type, { altKey, bubbles: true, cancelable: true })
    target.dispatchEvent(event)
    return event
  }

  beforeEach(() => {
    vi.useFakeTimers()
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key), setItem: (key: string, value: string) => store.set(key, value) })
    surface = document.createElement('div')
    root = document.createElement('div')
    root.innerHTML = '<p>First one. Next one.</p><div class="translation-output"><button class="translation-retry">Retry</button></div>'
    surface.appendChild(root)
    document.body.appendChild(surface)
    hit = root.firstChild!.firstChild!
    Object.defineProperty(document, 'caretPositionFromPoint', { configurable: true, value: () => ({ offsetNode: hit, offset: 1 }) })
    vi.spyOn(Range.prototype, 'getClientRects').mockReturnValue([new DOMRect(10, 10, 50, 16)] as unknown as DOMRectList)
    stop = bindSentenceGesture(surface, root, surface, el => Array.from(el.childNodes))
  })

  afterEach(() => {
    stop()
    surface.remove()
    Reflect.deleteProperty(document, 'caretPositionFromPoint')
    window.getSelection()?.removeAllRanges()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('rechecks a stationary pointer on translation arrival and ignores retry controls', async () => {
    const row = root.lastElementChild!
    mouse('mousemove', root.firstElementChild!)
    expect(preview()).toHaveLength(1)
    row.firstElementChild!.textContent = 'Retry now'
    hit = row.firstElementChild!.firstChild!
    await Promise.resolve()
    await vi.advanceTimersByTimeAsync(32)
    expect(preview()).toHaveLength(0)
    expect(mouse('mousedown', row.firstElementChild!).defaultPrevented).toBe(false)
    row.textContent = '第一句。第二句。'
    hit = row.firstChild!
    await Promise.resolve()
    await vi.advanceTimersByTimeAsync(32)
    expect(preview()).toHaveLength(1)
    expect(mouse('mousedown', row).defaultPrevented).toBe(true)
    expect(window.getSelection()?.toString()).toBe('第一句。')
    expect(takeSentenceHint()).toBe(false)
  })

  it('drops a pending drag, preview and click guard when the surface changes', () => {
    const line = root.firstElementChild!
    mouse('mousemove', line)
    mouse('mousedown', line)
    stop()
    expect(root.style.cursor).toBe('')
    expect(document.querySelector('.slax-sentence-preview')).toBeNull()
    expect(mouse('click', line, false).defaultPrevented).toBe(false)
    expect(window.getSelection()?.rangeCount).toBe(0)
    mouse('mousemove', line)
    expect(mouse('mousedown', line).defaultPrevented).toBe(false)
    expect(window.getSelection()?.rangeCount).toBe(0)
  })

  it('removes stale previews on scroll and cancels gestures on blur', async () => {
    const line = root.firstElementChild!
    mouse('mousemove', line)
    expect(preview()).toHaveLength(1)
    hit = document.body
    window.dispatchEvent(new Event('scroll'))
    await vi.advanceTimersByTimeAsync(32)
    expect(preview()).toHaveLength(0)
    hit = line.firstChild!
    mouse('mousemove', line)
    window.dispatchEvent(new Event('blur'))
    expect(preview()).toHaveLength(0)
    expect(root.style.cursor).toBe('')
  })
})
