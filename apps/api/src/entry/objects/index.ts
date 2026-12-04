import { SlaxJieba } from '@/utils/hybridSearch/jieba'
import { SlaxWebSocketServer } from '@/infra/message/websocket'
import { ScreenshotBrowser } from '@/entry/retired'

// Objects owns the stateless Durable Objects. Other Workers reach them only through namespace bindings.
// Screenshots render in the Browser Worker; the ScreenshotBrowser namespace stays behind its inert stub.
export default {
  async fetch(): Promise<Response> {
    return new Response('Not Found', { status: 404 })
  }
}

export { SlaxJieba, SlaxWebSocketServer, ScreenshotBrowser }
