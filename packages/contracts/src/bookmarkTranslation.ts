export type BookmarkTranslationRequest = { bookmark_uid: string; body_version: string }
export type BookmarkTranslationUnit = { id: string; source: string; occurrence: number; text: string }

export type BookmarkTranslationEvent =
  | { type: 'start'; language: string }
  | { type: 'batch'; units: BookmarkTranslationUnit[]; language: string }
  | {
      type: 'done'
      status: 'complete' | 'partial' | 'failed' | 'unavailable' | 'stale' | 'busy'
      reason?: 'article_limit' | 'unsupported_prose'
      retryable?: false
    }

export function parseBookmarkTranslationRequest(value: unknown): BookmarkTranslationRequest | null {
  if (!value || typeof value !== 'object') return null
  const { bookmark_uid, body_version } = value as Partial<BookmarkTranslationRequest>
  if (typeof bookmark_uid !== 'string' || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(bookmark_uid)) return null
  if (typeof body_version !== 'string' || !/^[\w-]{1,128}$/.test(body_version)) return null
  return { bookmark_uid, body_version }
}

const prose = 'h1,h2,h3,h4,h5,h6,p,li,figcaption,dt,dd'
const excluded = 'pre,code,table,svg,math,script,style,template,form,iframe,[hidden],[aria-hidden="true"]'
const paired = new Map([
  ['a', 'A'],
  ['strong', 'B'],
  ['b', 'B'],
  ['em', 'I'],
  ['i', 'I'],
  ['span', 'F'],
  ['mark', 'F'],
  ['del', 'F'],
  ['s', 'F'],
  ['u', 'F'],
  ['sup', 'F'],
  ['sub', 'F'],
  ['small', 'F']
])

interface TranslationNode {
  readonly nodeType: number
  readonly nodeValue: string | null
  readonly childNodes: ArrayLike<TranslationNode>
}

interface TranslationElement extends TranslationNode {
  readonly localName: string
  readonly textContent: string | null
  closest(selector: string): unknown
  matches(selector: string): boolean
  querySelector(selector: string): unknown
}

type Marker<T> =
  | { kind: 'open'; node: T; parent: string | null; needsContent: boolean }
  | { kind: 'close' | 'keep'; node: T; parent: string | null }
  | { kind: 'literal'; text: string; parent: string | null }

export type SnapshotTranslationSource<T> = { source: string; markers: Map<string, Marker<T>> }

function snapshotProseElements<T extends TranslationElement>(root: { querySelectorAll(selector: string): ArrayLike<T> }): T[] {
  return Array.from(root.querySelectorAll(prose)).filter(node => !node.closest(excluded))
}

export function snapshotTranslationTargets<T extends TranslationElement>(root: { querySelectorAll(selector: string): ArrayLike<T> }): T[] {
  return snapshotProseElements(root).filter(node => !node.querySelector(prose))
}

export function hasSnapshotTranslationProse(element: TranslationElement, ignoreNestedProse = false): boolean {
  const excludedChildren = ignoreNestedProse ? `${excluded},${prose}` : excluded
  const visit = (node: TranslationNode): boolean => {
    if (node.nodeType === 3) return /\p{L}/u.test((node.nodeValue ?? '').replace(/⟦[^⟧]*⟧/gu, ''))
    return node.nodeType === 1 && !(node as TranslationElement).matches(excludedChildren) && Array.from(node.childNodes).some(visit)
  }
  return !element.matches(excluded) && Array.from(element.childNodes).some(visit)
}

export function hasUncoveredSnapshotProse<T extends TranslationElement>(root: { querySelectorAll(selector: string): ArrayLike<T> }): boolean {
  return snapshotProseElements(root).some(node => node.querySelector(prose) && hasSnapshotTranslationProse(node, true))
}

export function snapshotTranslationSource<T extends TranslationElement>(element: T): SnapshotTranslationSource<T> | null {
  const markers = new Map<string, Marker<T>>()
  const parts: string[] = []
  let serial = 0
  const add = (id: string, marker: Marker<T>) => {
    markers.set(id, marker)
    parts.push(`⟦${id}⟧`)
  }
  const visit = (node: TranslationNode, parent: string | null): boolean => {
    if (node.nodeType === 3) {
      for (const part of (node.nodeValue ?? '').split(/((?:⟦[^⟦⟧]*⟧)+|[⟦⟧])/u)) {
        if (/[⟦⟧]/u.test(part)) add(`L${++serial}`, { kind: 'literal', text: part, parent })
        else parts.push(part)
      }
      return true
    }
    if (node.nodeType === 8) return true
    if (node.nodeType !== 1) return false
    const inline = node as T
    const tag = inline.localName
    if (inline.matches('[hidden],[aria-hidden="true"]')) return false
    if (tag === 'code' || tag === 'br') {
      add(`C${++serial}`, { kind: 'keep', node: inline, parent })
      return true
    }
    const prefix = paired.get(tag)
    if (!prefix || inline.matches(excluded)) return false
    const id = `${prefix}${++serial}`
    add(id, { kind: 'open', node: inline, parent, needsContent: Boolean(inline.textContent?.trim()) })
    if (!Array.from(inline.childNodes).every(child => visit(child, id))) return false
    add(`/${id}`, { kind: 'close', node: inline, parent: id })
    return true
  }
  if (!Array.from(element.childNodes).every(node => visit(node, null))) return null
  const source = parts.join('').replace(/\s+/gu, ' ').trim()
  return /\p{L}/u.test(source.replace(/⟦[^⟧]+⟧/gu, '')) ? { source, markers } : null
}

/** Translation text can reorder sibling markers, while parent links and each original entry stay intact. */
export function parseSnapshotTranslation<T>(unit: SnapshotTranslationSource<T>, text: string): Array<string | Marker<T>> | null {
  if (text.length > Math.max(2000, unit.source.length * 5)) return null
  const tokens: Array<string | Marker<T>> = []
  const parents: string[] = []
  const seen = new Set<string>()
  const populated = new Set<string>()
  let hasText = false
  for (const part of text.split(/(⟦[^⟦⟧]*⟧)/gu)) {
    if (!/[⟦⟧]/u.test(part)) {
      hasText ||= /\p{L}/u.test(part)
      if (part.trim()) for (const parent of parents) populated.add(parent)
      tokens.push(part)
      continue
    }
    const id = part.slice(1, -1)
    const marker = unit.markers.get(id)
    if (!part.startsWith('⟦') || !part.endsWith('⟧') || !marker || seen.has(id) || marker.parent !== (parents[parents.length - 1] ?? null)) return null
    seen.add(id)
    if (marker.kind === 'open') parents.push(id)
    if (marker.kind === 'keep' || marker.kind === 'literal') for (const parent of parents) populated.add(parent)
    if (marker.kind === 'close') {
      const open = parents.pop()!
      const start = unit.markers.get(open)
      if (start?.kind === 'open' && start.needsContent && !populated.has(open)) return null
    }
    tokens.push(marker)
  }
  return hasText && !parents.length && seen.size === unit.markers.size ? tokens : null
}
