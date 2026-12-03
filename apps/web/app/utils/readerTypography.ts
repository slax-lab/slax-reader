export const readerTextSizes = ['small', 'standard', 'large'] as const

export interface ReaderTypography {
  size: typeof readerTextSizes[number]
}

export const defaultReaderTypography: ReaderTypography = { size: 'standard' }

export function resolveReaderTypography(size: unknown): ReaderTypography {
  return {
    size: size === 'small' || size === 'large' ? size : 'standard'
  }
}
