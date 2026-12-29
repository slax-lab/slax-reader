import { caretPointAt, type GetTextNodes, sentenceRangeAt, unionRange } from './sentence'
import { retireSentenceHint } from './sentenceHint'

const controls = 'button, input, textarea, select, .translation-pending, .translation-retry'

/** One active article surface. The existing selection menus consume the native range. */
export function bindSentenceGesture(target: HTMLElement, root: HTMLElement, container: HTMLElement, textNodes: GetTextNodes) {
  const doc = root.ownerDocument
  const win = doc.defaultView!
  let anchor: Range | null = null
  let pointer: { x: number; y: number } | null = null
  let held = false
  let layer: HTMLElement | undefined
  let frame = 0
  let clickTimer: number | undefined

  function at(x: number, y: number) {
    const point = caretPointAt(doc, x, y)
    if (!point || !root.contains(point[0])) return null
    const element = point[0] instanceof Element ? point[0] : point[0].parentElement
    if (element?.closest(controls)) return null
    return sentenceRangeAt(point[0], point[1], root, textNodes)
  }

  function select(range: Range) {
    const selection = doc.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
  }

  function clearPreview() {
    layer?.replaceChildren()
  }

  function preview() {
    clearPreview()
    if (!held || anchor || !pointer) return
    const range = at(pointer.x, pointer.y)
    if (!range) return
    if (!layer || !layer.isConnected) {
      layer = doc.createElement('div')
      layer.setAttribute('aria-hidden', 'true')
      layer.className = 'slax-sentence-preview'
      container.appendChild(layer)
    }
    const base = container.getBoundingClientRect()
    for (const rect of Array.from(range.getClientRects())) {
      const box = doc.createElement('div')
      Object.assign(box.style, {
        position: 'absolute',
        pointerEvents: 'none',
        zIndex: '1',
        left: `${rect.left - base.left}px`,
        top: `${rect.top - base.top}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        borderRadius: '3px',
        background: 'var(--slax-sentence-preview-bg)',
        outline: '1px dashed var(--slax-sentence-preview-line)',
        outlineOffset: '1px'
      })
      layer.appendChild(box)
    }
  }

  // Translation updates can move the sentence under a stationary pointer.
  function refresh() {
    if (!held || !pointer || frame) return
    frame = win.requestAnimationFrame(() => {
      frame = 0
      preview()
    })
  }
  const changes = new MutationObserver(refresh)
  const layout = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(refresh)

  function hold(value: boolean) {
    if (held === value) return
    held = value
    root.style.cursor = held ? 'pointer' : ''
    if (held) {
      changes.observe(root, { childList: true, subtree: true, characterData: true })
      layout?.observe(root)
    } else {
      changes.disconnect()
      layout?.disconnect()
      win.cancelAnimationFrame(frame)
      frame = 0
      clearPreview()
    }
  }

  function hover(event: MouseEvent) {
    if (anchor) return
    pointer = event.target instanceof Element && event.target.closest(controls) ? null : { x: event.clientX, y: event.clientY }
    hold(event.altKey && !event.buttons)
    if (held) preview()
  }

  function leave() {
    pointer = null
    clearPreview()
  }

  function key(event: KeyboardEvent) {
    if (event.key !== 'Alt') return
    hold(event.type === 'keydown')
    preview()
  }

  function press(event: MouseEvent) {
    if (!event.altKey || event.button !== 0) return
    if (!(event.target instanceof Element) || !root.contains(event.target) || event.target.closest(controls)) return
    const range = at(event.clientX, event.clientY)
    if (!range) return
    event.preventDefault()
    clearPreview()
    anchor = range
    select(range)
    retireSentenceHint()
    doc.addEventListener('mousemove', drag)
    doc.addEventListener('mouseup', release)
    // Prevent the following click from opening a mark or downloading a link.
    win.clearTimeout(clickTimer)
    doc.addEventListener('click', swallow, true)
  }

  function drag(event: MouseEvent) {
    if (!anchor) return
    if (anchor.collapsed || !root.contains(anchor.commonAncestorContainer)) return reset()
    const current = at(event.clientX, event.clientY)
    if (current) select(unionRange(anchor, current))
  }

  function swallow(event: MouseEvent) {
    event.preventDefault()
    event.stopPropagation()
    dropGuard()
  }

  function dropGuard() {
    doc.removeEventListener('click', swallow, true)
  }

  function endDrag() {
    anchor = null
    doc.removeEventListener('mousemove', drag)
    doc.removeEventListener('mouseup', release)
  }

  function release() {
    endDrag()
    clickTimer = win.setTimeout(dropGuard, 0)
  }

  function reset() {
    const selection = anchor && doc.getSelection()
    if (selection?.anchorNode && root.contains(selection.anchorNode)) selection.removeAllRanges()
    endDrag()
    win.clearTimeout(clickTimer)
    dropGuard()
    hold(false)
    leave()
  }

  target.addEventListener('mousedown', press, true)
  target.addEventListener('mousemove', hover)
  target.addEventListener('mouseleave', leave)
  win.addEventListener('keydown', key)
  win.addEventListener('keyup', key)
  win.addEventListener('blur', reset)
  win.addEventListener('scroll', refresh, { passive: true })
  return () => {
    target.removeEventListener('mousedown', press, true)
    target.removeEventListener('mousemove', hover)
    target.removeEventListener('mouseleave', leave)
    win.removeEventListener('keydown', key)
    win.removeEventListener('keyup', key)
    win.removeEventListener('blur', reset)
    win.removeEventListener('scroll', refresh)
    reset()
    layer?.remove()
  }
}
