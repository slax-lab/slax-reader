import { loadCollection } from '../../utils/loadCollection'

import { createError, defineEventHandler, getQuery, setResponseHeader } from 'h3'

export default defineEventHandler(async event => {
  const code = event.context.params?.code
  if (!code) throw createError({ statusCode: 400, message: 'missing code' })

  const query = getQuery(event)
  if (query.reader === '1') {
    setResponseHeader(event, 'Cache-Control', 'private, no-store')
    const collection = await loadCollection(event, code, 'reader')
    if (collection.status !== 1 || !Array.isArray(collection.articles)) throw createError({ statusCode: 404 })
    return collection
  }

  // page 严格正整数，否则回落 1
  const n = Number(query.page)
  const page = Number.isInteger(n) && n >= 1 ? n : 1

  return await loadCollection(event, code, page)
})
