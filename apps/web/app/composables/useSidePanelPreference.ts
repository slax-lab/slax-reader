/**
 * Whether the snapshot detail page should auto-open its right side panel.
 *
 * Per device, not per account: screen width is a device property, and the
 * habit "don't pop the panel on this laptop" does not change with the login.
 *
 * - no record: open only when the window fits article + panel side by side
 * - 'closed': the user collapsed it once, stay collapsed
 * - 'open':   the user opened it by hand, open regardless of width
 * Last user action wins.
 *
 * Read once at page load, written on user clicks, so plain localStorage is
 * enough (same pattern as useOwnerInfo.ts); no reactive storage needed.
 */
export const SIDE_PANEL_AUTO_OPEN_KEY = 'slax:snapshot-panel-auto-open'
const LAYOUT_KEY = 'slax:snapshot-panel-layout'
export const PANEL_MIN_WIDTH = 380
export const DOCKED_MAX_WIDTH = 680

interface PanelLayout {
  overlay: boolean
  dockedWidth: number
  overlayWidth?: number
}

export function readPanelLayout(): PanelLayout {
  try {
    const value = JSON.parse(localStorage.getItem(LAYOUT_KEY) || 'null')
    const validWidth = (width: number) => Number.isFinite(width) && width >= PANEL_MIN_WIDTH
    if (typeof value?.overlay === 'boolean' && validWidth(value.dockedWidth) && value.dockedWidth <= DOCKED_MAX_WIDTH &&
      (validWidth(value.overlayWidth) || (!value.overlay && value.overlayWidth === undefined))) return value
  } catch {
    // Storage may be unavailable or malformed.
  }
  return { overlay: false, dockedWidth: 440 }
}

export function savePanelLayout(layout: PanelLayout) {
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout))
  } catch {
    // The in-memory layout still works without storage.
  }
}

/** Article column width; mirrors `contentW` in upstream useSnapshotLayout.ts. */
export const SNAPSHOT_CONTENT_WIDTH = 820

export type SidePanelAutoOpen = 'open' | 'closed' | ''

const read = (): SidePanelAutoOpen => {
  try {
    const v = localStorage.getItem(SIDE_PANEL_AUTO_OPEN_KEY)
    return v === 'open' || v === 'closed' ? v : ''
  } catch {
    return ''
  }
}

const write = (v: Exclude<SidePanelAutoOpen, ''>) => {
  try {
    localStorage.setItem(SIDE_PANEL_AUTO_OPEN_KEY, v)
  } catch {
    // private mode / storage disabled: behave as if nothing was remembered
  }
}

export function useSidePanelPreference() {
  const shouldAutoOpen = (windowWidth: number, panelWidth: number, overlay = false): boolean => {
    const pref = read()
    if (pref === 'closed') return false
    if (pref === 'open') return true
    return !overlay && windowWidth >= SNAPSHOT_CONTENT_WIDTH + panelWidth
  }

  const markOpened = () => write('open')
  const markClosed = () => write('closed')

  return { shouldAutoOpen, markOpened, markClosed }
}
