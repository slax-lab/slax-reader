export type BookmarkTranslationLanguage = 'zh-Hans' | 'en'
export type BookmarkTranslationInput = { bookmark_uid: string; body_version: string }
type WireMarker = { id: string; parent: string | null; kind: Marker<unknown>['kind']; needsContent?: boolean }
export type BookmarkTranslationSourceUnit = {
  id: string
  source: string
  occurrence: number
  markers: WireMarker[]
  before?: string
  after?: string
}
export type BookmarkTranslationRequest = BookmarkTranslationInput & {
  target_language: BookmarkTranslationLanguage
  units: BookmarkTranslationSourceUnit[]
}
export type BookmarkTranslationUnit = { id: string; source: string; occurrence: number; text: string; origin?: 'cache' | 'generated' }

export const SNAPSHOT_TRANSLATION_MAX_UNITS = 8
export const SNAPSHOT_TRANSLATION_MAX_CHARS = 2400
export const SNAPSHOT_TRANSLATION_MAX_CONTEXT = 240
export const SNAPSHOT_TRANSLATION_MAX_MARKERS = 120

export type BookmarkTranslationEvent =
  | { type: 'start'; language: string }
  | { type: 'batch'; units: BookmarkTranslationUnit[]; language: string }
  | {
      type: 'done'
      status: 'complete' | 'partial' | 'failed' | 'unavailable' | 'stale' | 'busy'
      reason?: 'article_limit' | 'unsupported_prose' | 'same_language'
      retryable?: false
      failed_ids?: string[]
    }

function parseSourceUnit(value: unknown): BookmarkTranslationSourceUnit | null {
  if (!value || typeof value !== 'object') return null
  const { id, source, occurrence, markers, before, after } = value as Partial<BookmarkTranslationSourceUnit>
  if (typeof id !== 'string' || !/^p[1-9][0-9]{0,6}$/.test(id) ||
      typeof source !== 'string' || !source.length || source.length > SNAPSHOT_TRANSLATION_MAX_CHARS ||
      typeof occurrence !== 'number' || !Number.isSafeInteger(occurrence) || occurrence < 0 ||
      !Array.isArray(markers) || markers.length > SNAPSHOT_TRANSLATION_MAX_MARKERS ||
      [before, after].some(context => context !== undefined && (typeof context !== 'string' || context.length > SNAPSHOT_TRANSLATION_MAX_CONTEXT))) return null

  const clean: WireMarker[] = []
  for (const marker of markers) {
    if (!marker || typeof marker.id !== 'string' || !/^\/?[ABIFCUSL][1-9][0-9]{0,3}$/.test(marker.id) ||
        (marker.parent !== null && (typeof marker.parent !== 'string' || !/^[ABIFUS][1-9][0-9]{0,3}$/.test(marker.parent)))) return null
    const { id, parent, kind } = marker
    if (kind === 'open' && /^[ABIFUS]/.test(id) && typeof marker.needsContent === 'boolean') clean.push({ id, parent, kind, needsContent: marker.needsContent })
    else if (kind === 'close' && id === '/' + parent && parent && /^[ABIFUS]/.test(parent)) clean.push({ id, parent, kind })
    else if ((kind === 'keep' && id.startsWith('C')) || (kind === 'literal' && id.startsWith('L'))) clean.push({ id, parent, kind })
    else return null
  }
  const unit = { id, source, occurrence, markers: clean, before, after }
  const parsed = wireSnapshotTranslationSource(unit)
  return parsed.markers.size === clean.length && parseSnapshotTranslation(parsed, source) ? unit : null
}

export function parseBookmarkTranslationRequest(value: unknown): BookmarkTranslationRequest | null {
  if (!value || typeof value !== 'object') return null
  const { bookmark_uid, body_version, target_language, units } = value as Partial<BookmarkTranslationRequest>
  if (typeof bookmark_uid !== 'string' || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(bookmark_uid)) return null
  if (typeof body_version !== 'string' || !/^[\w-]{1,128}$/.test(body_version)) return null
  if ((target_language !== 'en' && target_language !== 'zh-Hans') || !Array.isArray(units) || !units.length || units.length > SNAPSHOT_TRANSLATION_MAX_UNITS) return null
  const parsed = units.map(parseSourceUnit)
  if (parsed.some(unit => !unit) || new Set(parsed.map(unit => unit!.id)).size !== units.length) return null
  const sourceUnits = parsed as BookmarkTranslationSourceUnit[]
  if (sourceUnits.reduce((length, unit) => length + unit.source.length, 0) > SNAPSHOT_TRANSLATION_MAX_CHARS) return null
  return { bookmark_uid, body_version, target_language, units: sourceUnits }
}

const prose = 'h1,h2,h3,h4,h5,h6,p,li,figcaption,dt,dd'
const excluded = 'pre,code,table,svg,math,script,noscript,style,template,form,iframe,audio,video,[hidden],[aria-hidden="true"]'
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

export function snapshotTranslationMarkers(unit: SnapshotTranslationSource<unknown>): WireMarker[] {
  return Array.from(unit.markers, ([id, marker]) => ({
    id,
    parent: marker.parent,
    kind: marker.kind,
    ...(marker.kind === 'open' ? { needsContent: marker.needsContent } : {})
  }))
}

export function wireSnapshotTranslationSource(unit: BookmarkTranslationSourceUnit): SnapshotTranslationSource<null> {
  return {
    source: unit.source,
    markers: new Map<string, Marker<null>>(unit.markers.map(({ id, parent, kind, needsContent }) => {
      if (kind === 'open') return [id, { kind, parent, node: null, needsContent: !!needsContent }]
      if (kind === 'literal') return [id, { kind, parent, text: '' }]
      return [id, { kind, parent, node: null }]
    }))
  }
}

export function snapshotTranslationTargets<T extends TranslationElement>(root: { querySelectorAll(selector: string): ArrayLike<T> }): T[] {
  return Array.from(root.querySelectorAll(prose)).filter(node => !node.closest(excluded) && !node.querySelector(prose))
}

export function hasUncoveredSnapshotProse(root: TranslationNode, covered: ReadonlySet<TranslationNode>): boolean {
  const excludedFromCoverage = `${excluded},head,title`
  const pending = Array.from(root.childNodes)
  while (pending.length) {
    const node = pending.pop()!
    if (node.nodeType === 3 && /\p{L}/u.test((node.nodeValue ?? '').replace(/⟦[^⟧]*⟧/gu, ''))) return true
    if (node.nodeType !== 1 || covered.has(node) || (node as TranslationElement).matches(excludedFromCoverage)) continue
    for (const child of Array.from(node.childNodes)) pending.push(child)
  }
  return false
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
