import { resolveAppDocumentAppearance } from '~/utils/appDocumentAppearance'

export default defineNuxtRouteMiddleware(to => {
  const appearance = resolveAppDocumentAppearance(to.path, to.query['slax-embed-appearance'])
  // Nuxt Color Mode renders the forced mode and theme attributes on the server,
  // including on prerendered agreements that omit client scripts.
  if (appearance) to.meta.colorMode = appearance
})
