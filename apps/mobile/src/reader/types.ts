import type {ReaderCommand as EmbeddedReaderCommand} from '@slax-reader/reader-embed/types'
import type {ReaderAppearance} from './appearance.ts'

export * from '@slax-reader/reader-embed/types'

export type ReaderCommand = EmbeddedReaderCommand
  | {operation: 'setAppearance'; argument: {appearance: ReaderAppearance; documentTop?: number}}
  | {operation: 'setNightMode'; argument: boolean}
