import { explicitLanguage, languageLinks, localizedPath, publicPath } from '../../../app/utils/publicLanguage'

import { readerBookmarkUuid } from '@slax-reader/contracts/bookmarks'
import { describe, expect, it } from 'vitest'

describe('public language paths', () => {
  it('keeps the collection code and optional article ID on public reader paths', () => {
    for (const prefix of ['', '/en', '/zh']) {
      for (const suffix of ['', '/', '/article']) {
        const path = prefix + '/cp/book' + suffix
        expect(publicPath.test(path)).toBe(true)
        expect(localizedPath(path, 'zh')).toBe('/zh/cp/book' + suffix)
        expect(explicitLanguage(path)).toBe(prefix.slice(1) || undefined)
      }
    }
    for (const path of ['/cp', '/en/cp/', '/cp//article', '/cp/a/b/c', '/fr/cp/a/b']) expect(publicPath.test(path)).toBe(false)
  })

  it('changes language without losing page, entry attribution or highlight', () => {
    expect(localizedPath('/zh/c/book?page=2#week', 'en')).toBe('/en/c/book?page=2#week')
    expect(localizedPath('/b/a?_slax_entry=discovery#here', 'zh')).toBe('/zh/b/a?_slax_entry=discovery#here')
    expect(languageLinks('https://example.test','/zh/c/a?page=2').map(item=>item.href)).toEqual(['https://example.test/zh/c/a?page=2','https://example.test/en/c/a?page=2','https://example.test/c/a?page=2'])
    for (const path of ['/zh/c/a/b', '/zh/c/a', '/zh/discovery', '/zh/b/a']) expect(explicitLanguage(path)).toBe('zh')
    for (const path of ['/en/settings','/en/c/abc/b/private','/en/bookmarks','/en/terms','/fr/discovery']) expect(publicPath.test(path)).toBe(false)
  })
  it('continues saving Reader links by UUID only for configured origins', () => {
    const id='11111111-1111-1111-1111-111111111111'
    const origins=['https://reader.test']
    for (const prefix of ['', '/en', '/zh']) {
      expect(readerBookmarkUuid(origins[0]+prefix+'/b/'+id+'?x=y',origins)).toBe(id)
      expect(readerBookmarkUuid('https://other.test'+prefix+'/b/'+id,origins)).toBeNull()
    }
  })
})
