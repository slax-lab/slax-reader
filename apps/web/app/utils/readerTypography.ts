export const readerTextSizes = ['small', 'standard', 'large'] as const

export interface ReaderTypography {
  size: typeof readerTextSizes[number]
}

// Multipliers applied to each surface's Standard sizes. Article prose mirrors
// these values in BookmarkArticle.vue's [data-reader-size] rules.
export const readerTextScale: Record<ReaderTypography['size'], number> = { small: 0.875, standard: 1, large: 1.125 }

export const defaultReaderTypography: ReaderTypography = { size: 'standard' }

export function resolveReaderTypography(size: unknown): ReaderTypography {
  return {
    size: size === 'small' || size === 'large' ? size : 'standard'
  }
}
