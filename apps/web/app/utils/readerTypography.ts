export const readerTextSizes = ['small', 'standard', 'large'] as const
export const readerTypefaces = ['original', 'serif', 'sans-serif'] as const

export interface ReaderTypography {
  size: typeof readerTextSizes[number]
  typeface: typeof readerTypefaces[number]
}

export const defaultReaderTypography: ReaderTypography = { size: 'standard', typeface: 'original' }

export function resolveReaderTypography(size: unknown, typeface: unknown): ReaderTypography {
  return {
    size: size === 'small' || size === 'large' ? size : 'standard',
    typeface: typeface === 'serif' || typeface === 'sans-serif' ? typeface : 'original'
  }
}
