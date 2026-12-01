import { describe, expect, it } from 'vitest'
import { hasReaderProse, readReaderAppearance, writeReaderAppearance } from '~/composables/useReaderAppearance'

describe('reader appearance preferences', () => {
  it('keeps independent overrides and clears only those values', () => {
    const storage = new Map([['other', 'kept']])
    const port = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => { storage.set(key, value) },
      removeItem: (key: string) => { storage.delete(key) }
    }

    expect(readReaderAppearance(port)).toEqual({ size: 'standard', typeface: 'original' })
    writeReaderAppearance(port, { size: 'large', typeface: 'serif' })
    writeReaderAppearance(port, { ...readReaderAppearance(port), size: 'small' })
    expect(readReaderAppearance(port)).toEqual({ size: 'small', typeface: 'serif' })
    writeReaderAppearance(port, { size: 'standard', typeface: 'original' })
    expect([...storage]).toEqual([['other', 'kept']])
  })

  it('includes readable HTML and excludes PDFs without metadata and photo presentations', () => {
    expect(hasReaderProse({ content: '<p>Readable</p>' })).toBe(true)
    expect(hasReaderProse({ type: 'pdf', content: '<p>Loading</p>' })).toBe(false)
    expect(hasReaderProse({ content: ' <slax-photo-swipe-topic></slax-photo-swipe-topic>' })).toBe(false)
    expect(hasReaderProse(undefined)).toBe(false)
  })
})
