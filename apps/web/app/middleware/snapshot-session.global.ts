export default defineNuxtRouteMiddleware((to, from) => {
  const navigation = useSnapshotSessionNavigation()
  navigation.value = to.path !== from.path && /^\/(?:(?:en|zh)\/)?b\/[^/]+\/?$/.test(to.path) ? to.path : null
})
