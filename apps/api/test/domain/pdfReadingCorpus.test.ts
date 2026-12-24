import { describe, expect, it } from 'vitest'
import { extractPdfMetadata, extractPdfText } from '../../src/utils/pdf'
import { pdfFirstPageTitle } from '../../src/utils/pdfTitle'
import { pdfFixture } from '../helpers/pdfFixture'
import { mixedLayoutFixture, pdfTitleCorpus, shortCjkRuns } from '../helpers/pdfReadingCorpus'

describe('New PDF title policy regression corpus', () => {
  it.each(pdfTitleCorpus)('$label', async ({ filename, expected, bytes }) => {
    expect(await extractPdfMetadata(bytes(), filename)).toMatchObject({ title: expected })
    expect(await extractPdfText(bytes(), filename)).toMatchObject({ title: expected })
  })

  it('recognizes a short CJK heading from text geometry', () => {
    const items = shortCjkRuns.map(run => ({
      str: run.text,
      width: run.text.length * run.size,
      transform: [run.size, 0, 0, run.size, run.x, run.y]
    }))
    expect(pdfFirstPageTitle(items, { width: 595, height: 842, transform: [1, 0, 0, -1, 0, 842] }, true)).toBe('机器学习')
  })

  it('does not infer a heading from a scanned page', async () => {
    expect((await extractPdfMetadata(pdfFixture(['']), 'scan.pdf')).title).toBeUndefined()
  })

  it('collects rotated viewport dimensions during extraction', async () => {
    const result = await extractPdfText(mixedLayoutFixture(), 'mixed.pdf')
    expect(result.page_sizes).toEqual([
      [320, 200, 0],
      [200, 320, 90],
      [320, 200, 180],
      [200, 320, 270]
    ])
  })
})

describe('Reader layout corpus fixtures', () => {
  it('contains both columns and the following rotated page', async () => {
    const { columnFixture } = await import('../helpers/pdfReadingCorpus')
    const result = await extractPdfText(columnFixture(), 'columns.pdf')
    expect(result.pages).toBe(2)
    expect(result.text).toContain('Left first')
    expect(result.text).toContain('Right second')
    expect(result.text).toContain('Start of page')
  })

  it('provides a 500-page document with a labeled final page', async () => {
    const { longFixture } = await import('../helpers/pdfReadingCorpus')
    const result = await extractPdfText(longFixture(), 'long.pdf')
    expect(result.pages).toBe(500)
    expect(result.text).toContain('Page text 500')
  })
})
