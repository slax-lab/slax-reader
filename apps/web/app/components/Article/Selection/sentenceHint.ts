/**
 * Display budget for the key-assisted sentence selection hint, kept as one integer per browser.
 * Each display spends one unit; a key-assisted selection or a dismissal spends the rest.
 */

export const SENTENCE_HINT_STORAGE_KEY = 'slax.sentence-selection-hint'
export const SENTENCE_HINT_LIMIT = 3

function read(storage: Storage | undefined): number {
  try {
    const n = Number.parseInt(storage?.getItem(SENTENCE_HINT_STORAGE_KEY) ?? '0', 10)
    return Number.isFinite(n) && n > 0 ? n : 0
  } catch {
    return 0
  }
}

function write(storage: Storage | undefined, n: number) {
  try {
    storage?.setItem(SENTENCE_HINT_STORAGE_KEY, String(n))
  } catch {
    // Storage may be unavailable; the hint must never block the toolbar.
  }
}

const defaultStorage = (): Storage | undefined => {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage
  } catch {
    return undefined
  }
}

/** Returns true and spends one display when the hint may be shown. */
export function takeSentenceHint(storage: Storage | undefined = defaultStorage()): boolean {
  const n = read(storage)
  if (n >= SENTENCE_HINT_LIMIT) return false
  write(storage, n + 1)
  return true
}

/** Stops the hint permanently in this browser. */
export function retireSentenceHint(storage: Storage | undefined = defaultStorage()) {
  if (read(storage) < SENTENCE_HINT_LIMIT) write(storage, SENTENCE_HINT_LIMIT)
}
