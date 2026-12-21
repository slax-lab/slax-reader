export const SIDE_PANEL_SELECTOR = 'aside.side-panel'

const isEditable = (el: Element | null): boolean =>
  !!el && ((el as HTMLElement).isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')

/**
 * Whether a keydown is the snapshot side-panel shortcut (⌃⇧Z on macOS, Ctrl+Shift+Z elsewhere).
 * macOS redo is ⌘⇧Z, so ⌃⇧Z never needs to yield to a text field. Elsewhere Ctrl+Shift+Z is redo,
 * so it yields to editable fields outside the side panel only.
 */
export const isSidePanelShortcut = (e: KeyboardEvent, isMac: boolean): boolean => {
  if (e.key !== 'z' && e.key !== 'Z') return false
  if (!e.ctrlKey || !e.shiftKey || e.metaKey || e.altKey) return false
  if (isMac) return true
  const target = e.target instanceof Element ? e.target : null
  return !isEditable(target) || !!target?.closest(SIDE_PANEL_SELECTOR)
}

/** Moves focus out of the side panel so a closed panel does not keep a hidden focused field. */
export const releaseSidePanelFocus = (doc: Document = document) => {
  const active = doc.activeElement
  if (active instanceof HTMLElement && active.closest(SIDE_PANEL_SELECTOR)) active.blur()
}
