import { injectSpeedtestRace, SPEEDTEST_PATH } from '../utils/speedtestRace'

export default defineNitroPlugin(nitroApp => {
  nitroApp.hooks.hook('render:html', (html, { event }) => {
    if (getRequestURL(event).pathname !== SPEEDTEST_PATH) return
    const { app, assetMirrorUrl } = useRuntimeConfig(event)
    if (!assetMirrorUrl || app.cdnURL) return
    const head = injectSpeedtestRace(html.head.join(''), assetMirrorUrl, app.buildAssetsDir)
    if (head) html.head = [head]
  })
})
