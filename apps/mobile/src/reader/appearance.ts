import {PREFERENCE_KEYS, type PreferenceValues} from '../data/preferences.ts'

export const readerTextSizes = ['small', 'standard', 'large'] as const
export const readerTypefaces = ['original', 'serif', 'sans-serif'] as const

export interface ReaderAppearance {
  size: typeof readerTextSizes[number]
  typeface: typeof readerTypefaces[number]
}

export const defaultReaderAppearance: ReaderAppearance = {size: 'standard', typeface: 'original'}

export function readReaderTextSize(values: PreferenceValues): ReaderAppearance['size'] {
  const size = values[PREFERENCE_KEYS.readerTextSize]
  return size === 'small' || size === 'large' ? size : 'standard'
}

export function readReaderTypeface(values: PreferenceValues): ReaderAppearance['typeface'] {
  const typeface = values[PREFERENCE_KEYS.readerTypeface]
  return typeface === 'serif' || typeface === 'sans-serif' ? typeface : 'original'
}

export function writeReaderAppearance(values: PreferenceValues, changes: Partial<ReaderAppearance>) {
  if (changes.size === 'standard') delete values[PREFERENCE_KEYS.readerTextSize]
  else if (changes.size) values[PREFERENCE_KEYS.readerTextSize] = changes.size
  if (changes.typeface === 'original') delete values[PREFERENCE_KEYS.readerTypeface]
  else if (changes.typeface) values[PREFERENCE_KEYS.readerTypeface] = changes.typeface
}
