import { hasReaderProse, readReaderAppearance, writeReaderAppearance } from '~/composables/useReaderAppearance'
import { describe, expect, it } from 'vitest'

describe('reader appearance preferences', () => {
  it('preserves a saved size and ignores legacy typeface overrides', () => {
    const storage = new Map([['other', 'kept']])
    const port = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => { storage.set(key, value) },
      removeItem: (key: string) => { storage.delete(key) }
    }

    expect(readReaderAppearance(port)).toEqual({ size: 'standard' })
    storage.set('slax:reader-typeface', 'serif')
    storage.set('slax:reader-text-size', 'large')
    expect(readReaderAppearance(port)).toEqual({ size: 'large' })
    writeReaderAppearance(port, { size: 'small' })
    expect(readReaderAppearance(port)).toEqual({ size: 'small' })
    writeReaderAppearance(port, { size: 'standard' })
    expect(readReaderAppearance(port)).toEqual({ size: 'standard' })
    expect(storage.get('other')).toBe('kept')
  })

  it('includes readable HTML and excludes PDFs without metadata and photo presentations', () => {
    expect(hasReaderProse({ content: '<p>Readable</p>' })).toBe(true)
    expect(hasReaderProse({ type: 'pdf', content: '<p>Loading</p>' })).toBe(false)
    expect(hasReaderProse({ content: ' <slax-photo-swipe-topic></slax-photo-swipe-topic>' })).toBe(false)
    expect(hasReaderProse(undefined)).toBe(false)
  })
})
