export default defineEventHandler(async event => {
  if (!['GET', 'HEAD'].includes(event.method)) throw createError({ statusCode: 405 })
  const uuid = event.context.params?.uuid
  if (!uuid) throw createError({ statusCode: 400 })
  const { BACKEND } = event.context.cloudflare.env as unknown as {
    BACKEND: { fetch: (input: string, init: RequestInit) => Promise<Response> }
  }
  const config = useRuntimeConfig(event)
  const token = getCookie(event, config.public.COOKIE_TOKEN_NAME as string)
  const range = getHeader(event, 'range')
  const headers = new Headers()
  const authorization = getHeader(event, 'authorization')
  if (authorization) headers.set('Authorization', authorization)
  else if (token) headers.set('Authorization', 'Bearer ' + token)
  if (range) headers.set('Range', range)
  return BACKEND.fetch('https://content.internal/content/pdf?uuid=' + encodeURIComponent(uuid), {
    method: event.method,
    headers
  })
})
