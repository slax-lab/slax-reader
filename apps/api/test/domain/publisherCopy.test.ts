import { describe, expect, it, vi } from 'vitest'
import { CollectionService } from '@/domain/collection'
import { headlineCopy, collectionCopy, mergeCopy } from '@/utils/publisherCopy'
import { isApiKeyRouteAllowed } from '@/middleware/cliAuth'

const ctx = (id: number) => ({ getUserId: () => id, env: { PUBLISHER_USER_IDS: '7,9' } }) as never
const request = { field: 'title', id: 'uid', source: 'A & B', values: { zh: '甲与乙' } } as const
describe('publisher copy', () => {
  it('preserves other languages and invalidates changed sources and aliases', () => {
    const first = mergeCopy('A &amp; B', null, request)
    const title_translations = mergeCopy('A & B', first, { ...request, values: { en: 'A & B' } })
    expect(headlineCopy({ title: 'A & B', title_translations })).toEqual({ title_translations: { zh: '甲与乙', en: 'A & B' } })
    expect(headlineCopy({ alias_title: '   ', title: 'A & B', title_translations })).toEqual({ title_translations: { zh: '甲与乙', en: 'A & B' } })
    expect(headlineCopy({ alias_title: 'Updated', title: 'A & B', title_translations })).toEqual({})
    expect(collectionCopy({ display_name: 'New', description: 'A & B', translations: { display_name: first, description: first } })).toEqual({
      translations: { description: request.values }
    })
    expect(() => mergeCopy('Updated', first, request)).toThrow()
    for (const values of [{ zh: '' }, { zh: '<b>fake</b>' }, { zh: 3 }, { fr: 'Bonjour' }, {}]) {
      expect(() => mergeCopy('A & B', first, { ...request, values: values as never })).toThrow()
    }
  })
  it('allows the exact POST only and scopes changes to the publisher', async () => {
    const path = '/v1/collection/publisher_copy'
    expect(isApiKeyRouteAllowed(path, 'POST')).toBe(true)
    expect(isApiKeyRouteAllowed(path, 'GET')).toBe(false)
    expect(isApiKeyRouteAllowed(path + '/extra', 'POST')).toBe(false)
    const saveTitleTranslations = vi.fn()
    const getUserBookmarkByUId = vi.fn((_id, owner) => (owner === 7 ? { id: 4, bookmark: { title: 'Original' }, alias_title: 'A &amp; B' } : null))
    const service = new CollectionService({ getUserShareCollectByCode: () => ({ owner_id: 7 }) } as never, {} as never, { getUserBookmarkByUId, saveTitleTranslations } as never)
    await expect(service.publisherCopy(ctx(5), request)).rejects.toThrow()
    expect(getUserBookmarkByUId).not.toHaveBeenCalled()
    await expect(service.publisherCopy(ctx(9), request)).rejects.toThrow()
    await expect(service.publisherCopy(ctx(9), { ...request, field: 'description' })).rejects.toThrow()
    expect(saveTitleTranslations).not.toHaveBeenCalled()
    expect(await service.publisherCopy(ctx(7), request)).toEqual({ source: 'A & B', values: request.values })
    const stored = { source: 'A &amp; B', values: request.values }
    expect(saveTitleTranslations).toHaveBeenCalledWith(4, stored)
    expect(headlineCopy({ title: stored.source, title_translations: stored })).toEqual({ title_translations: stored.values })
    expect(mergeCopy(stored.source, stored, { ...request, values: { en: 'A & B' } }).values).toEqual({ ...request.values, en: 'A & B' })
  })
})
