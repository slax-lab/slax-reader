import { afterEach, describe, expect, it, vi } from 'vitest'
import { publicPaperTitle } from '../../src/infra/external/pdfPaper'

afterEach(() => vi.unstubAllGlobals())
const atom = (id: string, title: string) => `<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>http://arxiv.org/abs/${id}</id><title>${title}</title></entry></feed>`

describe('Public paper title lookup', () => {
  it('requests only the exact public arXiv identifier', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(atom('2406.00845v1', 'A Public Paper')))
    vi.stubGlobal('fetch', fetch)
    expect(await publicPaperTitle('https://arxiv.org/pdf/2406.00845v1')).toBe('A Public Paper')
    expect(String(fetch.mock.calls[0]?.[0])).toBe('https://export.arxiv.org/api/query?id_list=2406.00845v1')
    expect(fetch).toHaveBeenCalledOnce()
  })

  it('rejects a different returned identifier', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(atom('2406.00846', 'Wrong Paper'))))
    expect(await publicPaperTitle('https://arxiv.org/abs/2406.00845')).toBeUndefined()
  })

  it('falls back when the service is unavailable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new DOMException('Timed out', 'AbortError')))
    expect(await publicPaperTitle('https://arxiv.org/abs/2406.00845')).toBeUndefined()
  })

  it.each([
    'https://example.com/paper.pdf?arxiv=2406.00845',
    'https://arxiv.org.example.com/pdf/2406.00845',
    'https://arxiv.org/pdf/not-an-id',
    'https://example.com/10.1234/example'
  ])('does not look up identifiers from an ineligible URL %s', async url => {
    const fetch = vi.fn()
    vi.stubGlobal('fetch', fetch)
    expect(await publicPaperTitle(url)).toBeUndefined()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('checks the DOI in the Crossref record', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: { DOI: '10.1234/example', title: ['A DOI Paper'] } })))
    vi.stubGlobal('fetch', fetch)
    expect(await publicPaperTitle('https://doi.org/10.1234/example')).toBe('A DOI Paper')
    expect(String(fetch.mock.calls[0]?.[0])).toMatch(/^https:\/\/api\.crossref\.org\/works\//)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: { DOI: '10.1234/other', title: ['Wrong Paper'] } }))))
    expect(await publicPaperTitle('https://doi.org/10.1234/example')).toBeUndefined()
  })
})
