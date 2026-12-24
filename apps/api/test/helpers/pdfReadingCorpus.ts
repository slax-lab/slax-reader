import { pdfFixture, type PdfTextRun } from './pdfFixture'
import { titlePage, visiblePdfTitle } from './pdfTitleFixture'

/** Generated PDFs and synthetic text geometry. No external documents are required. */
export const pdfTitleCorpus = [
  {
    label: 'multiline heading with rotated margin identifier',
    filename: '2406.00845.pdf',
    expected: visiblePdfTitle,
    bytes: () => pdfFixture([''], [], 'Untitled', undefined, 'Untitled', titlePage)
  },
  {
    label: 'aligned short final heading line and export label',
    filename: 'export.pdf',
    expected: 'Reading Documents with AI',
    bytes: () =>
      pdfFixture([''], [], 'Microsoft Word - 12345', undefined, undefined, [
        { text: 'Reading Documents with', size: 20, x: 90, y: 700 },
        { text: 'AI', size: 20, x: 90, y: 675 },
        { text: 'Example Author', size: 12, x: 90, y: 630 },
        { text: 'Ordinary body text provides the reference size for this heading.', size: 10, x: 70, y: 540 },
        { text: 'A second ordinary line establishes the body font.', size: 10, x: 70, y: 525 }
      ])
  },
  {
    label: 'meaningful Info title with placeholder XMP',
    filename: 'export.pdf',
    expected: 'A Study of Reading',
    bytes: () => pdfFixture(['Body text'], [], 'A Study of Reading', undefined, 'Untitled')
  },
  {
    label: 'generic download basename cannot hide a usable Info title',
    filename: 'download.pdf',
    expected: 'Introduction to Computing',
    bytes: () => pdfFixture(['Body text'], [], 'Introduction to Computing', undefined, 'Download')
  },
  {
    label: 'identifier in XMP with a real page heading',
    filename: '2406.00845.pdf',
    expected: visiblePdfTitle,
    bytes: () => pdfFixture([''], [], undefined, undefined, '2406.00845', titlePage)
  },
  {
    label: 'trusted XMP over Info',
    filename: 'download.pdf',
    expected: 'Research Notes',
    bytes: () => pdfFixture(['Body text'], [], 'Info Title', undefined, 'Research Notes')
  },
  {
    label: 'short numeric title supported by metadata',
    filename: 'scan.pdf',
    expected: '1984',
    bytes: () => pdfFixture([''], [], '1984', undefined, '1984')
  }
] as const

export const shortCjkRuns: PdfTextRun[] = [
  { text: '机器学习', size: 24, x: 90, y: 700 },
  { text: '张三 李四', size: 12, x: 90, y: 655 },
  { text: 'This paragraph uses ordinary body text for comparison.', size: 10, x: 70, y: 550 },
  { text: 'Further text establishes the body font size.', size: 10, x: 70, y: 535 }
]

export const mixedLayoutFixture = () => pdfFixture(['First page', 'Second page', '', 'Fourth page'], [0, 90, 180, 270])

/** Expected selection text and one-based page ranges for reader tests. */
export const passageLabels = [
  { label: 'multiline', text: 'First line\nSecond line', pages: [1, 1] },
  { label: 'two columns, left flow', text: 'Left first\nLeft second', pages: [1, 1] },
  { label: 'mixed CJK and Latin', text: '机器学习 AI', pages: [1, 1] },
  { label: 'cross-page', text: 'End of page\nStart of page', pages: [1, 2] },
  { label: 'rotated page', text: 'Rotated text', pages: [2, 2] }
] as const

/** ASCII text is embedded in a real PDF; CJK geometry is supplied separately above. */
export const columnRuns: PdfTextRun[] = [
  { text: 'Left first', size: 14, x: 50, y: 700 },
  { text: 'Left second', size: 14, x: 50, y: 680 },
  { text: 'Right first', size: 14, x: 330, y: 700 },
  { text: 'Right second', size: 14, x: 330, y: 680 },
  { text: 'End of page', size: 14, x: 50, y: 100 }
]
export const columnFixture = () => pdfFixture(['', 'Start of page'], [0, 90], undefined, undefined, undefined, columnRuns)
export const longFixture = () => pdfFixture(Array.from({ length: 500 }, (_, index) => `Page text ${index + 1}`))
