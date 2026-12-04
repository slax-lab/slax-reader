import {PREFERENCE_KEYS, type PreferenceValues} from '../data/preferences.ts'

export const readerTextSizes = ['small', 'standard', 'large'] as const
export type ReaderTextSize = typeof readerTextSizes[number]
export const readerTextScales: Record<ReaderTextSize, number> = {small: 0.875, standard: 1, large: 1.125}

export interface ReaderAppearance {
  size: ReaderTextSize
}

export const defaultReaderAppearance: ReaderAppearance = {size: 'standard'}

export function readReaderTextSize(values: PreferenceValues): ReaderTextSize {
  const size = values[PREFERENCE_KEYS.readerTextSize]
  return size === 'small' || size === 'large' ? size : 'standard'
}

export function writeReaderAppearance(values: PreferenceValues, {size}: ReaderAppearance) {
  if (size === 'standard') delete values[PREFERENCE_KEYS.readerTextSize]
  else values[PREFERENCE_KEYS.readerTextSize] = size
}
