import { resolveAppDocumentAppearance } from '~/utils/appDocumentAppearance'

export default defineNuxtRouteMiddleware(to => {
  const appearance = resolveAppDocumentAppearance(to.path, to.query['slax-embed-appearance'])
  if (appearance) to.meta.colorMode = appearance
})
