// Real snapshot layout and article CSS with the real reflow anchor; no account services.
// Run from the repository root, then open http://127.0.0.1:4325/ and drive it through window.fixture.
import transformerDirectives from '@unocss/transformer-directives'
import { createJiti } from 'jiti'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as sass from 'sass'
import { createGenerator } from 'unocss'

const web = fileURLToPath(new URL('../../../', import.meta.url))
const require = createRequire(resolve(web, 'package.json'))
const { parse, compileStyle } = require('vue/compiler-sfc')
const { build } = createRequire(require.resolve('wrangler'))('esbuild')
const { default: MagicString } = createRequire(require.resolve('@unocss/transformer-directives'))('magic-string')
const uno = await createGenerator(await createJiti(import.meta.url).import(resolve(web, 'uno.config.ts'), { default: true }))
const transformer = transformerDirectives({ applyVariable: ['--at-apply', '--style'] })
const id = 'data-v-reflow-anchor-check'
const port = Number(process.env.PORT || 4325)
const origin = `http://127.0.0.1:${port}`

async function style(source, filename, scoped) {
  const css = sass.compileString(source.replaceAll('~~/', web + '/'), { loadPaths: [dirname(filename), resolve(web, 'node_modules')] }).css
  const code = new MagicString(css)
  await transformer.transform(code, filename + '.css', { uno })
  const result = compileStyle({ source: code.toString(), filename, id, scoped })
  assert.deepEqual(result.errors, [])
  return result.code
}
const sfcStyles = async file => {
  const path = resolve(web, file)
  const { descriptor } = parse(readFileSync(path, 'utf8'), { filename: path })
  return Promise.all(descriptor.styles.map(s => style(s.content, path, !!s.scoped)))
}
const css = [
  readFileSync(resolve(web, 'styles/theme.tokens.css'), 'utf8'),
  readFileSync(resolve(web, 'styles/theme.css'), 'utf8'),
  await style(readFileSync(resolve(web, 'styles/global.scss'), 'utf8'), resolve(web, 'styles/global.scss'), false),
  ...(await sfcStyles('app/components/Layouts/SnapshotDetailLayout.vue')),
  ...(await sfcStyles('app/components/Article/BookmarkArticle.vue'))
].join('\n')

const client = (await build({
  stdin: { contents: `
    import { createApp, defineComponent, h, ref } from 'vue';
    import { useReflowAnchor } from './app/composables/useReflowAnchor';
    const prose = ref();
    const query = new URL(location.href).searchParams;
    const element = document.querySelector('.html-text');
    if (query.has('noanchor')) document.documentElement.style.overflowAnchor = 'none';
    if (!query.has('off')) createApp(defineComponent({ setup() { prose.value = element; useReflowAnchor(prose); return () => h('span'); } })).mount('#anchor-host');
    const layout = document.querySelector('.snapshot-detail-layout');
    const header = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--slax-header-h-snapshot')) || 56;
    const frame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));
    const charTop = (node, offset) => { const r = document.createRange(); r.setStart(node, offset); r.setEnd(node, Math.min(offset + 1, node.length)); return r.getClientRects()[0]?.top; };
    let probe = null;
    window.fixture = {
      setPush: px => layout.style.setProperty('--slax-push-amount', px + 'px'),
      scrollToY: y => scrollTo({ top: y, behavior: 'instant' }),
      articleWidth: () => element.getBoundingClientRect().width,
      // Independent of the anchor: the character at the reading line, sampled every frame.
      startProbe() {
        const line = header() + 10, x = element.getBoundingClientRect().left + 40;
        const c = document.caretRangeFromPoint ? document.caretRangeFromPoint(x, line) : (() => { const p = document.caretPositionFromPoint(x, line); const r = document.createRange(); r.setStart(p.offsetNode, p.offset); return r; })();
        probe = { node: c.startContainer, offset: c.startOffset, top: charTop(c.startContainer, c.startOffset), max: 0, run: true, frames: 0 };
        // Sampled after the frame is rendered: resize observers (and the anchor's correction) run after animation frame callbacks.
        const sample = () => { probe.max = Math.max(probe.max, Math.abs(charTop(probe.node, probe.offset) - probe.top)); };
        const tick = () => { if (!probe.run) return; probe.frames++; setTimeout(sample, 0); requestAnimationFrame(tick); };
        requestAnimationFrame(tick);
        return probe.node.textContent.slice(probe.offset, probe.offset + 30);
      },
      stopProbe() { probe.run = false; return { final: Math.round(charTop(probe.node, probe.offset) - probe.top), max: Math.round(probe.max), frames: probe.frames, scrollY: Math.round(scrollY) }; },
      // Screen top of a paragraph, for navigation targets.
      targetTop: idValue => document.getElementById(idValue).getBoundingClientRect().top - header(),
      jump: (idValue, behavior) => document.getElementById(idValue).scrollIntoView({ block: 'start', behavior }),
      frames: async n => { for (let i = 0; i < n; i++) await frame(); },
    };
  `, resolveDir: web, loader: 'ts' },
  bundle: true, write: false, format: 'esm', platform: 'browser', logLevel: 'silent', alias: { '~': resolve(web, 'app') },
  define: { 'import.meta.server': 'false', 'import.meta.client': 'true' }
})).outputFiles[0].text

const words = 'The deep adoption of AI at Anthropic makes it a useful case as AI diffuses and improves the organization of work could shift as it has in prior waves of technological change'.split(' ')
let seed = 7
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const paragraph = index => Array.from({ length: 60 + Math.floor(random() * 140) }, () => words[Math.floor(random() * words.length)]).join(' ')
// One wrapper child, as in production articles whose whole body sits inside a single element.
const body = '<div>' + Array.from({ length: 80 }, (_, i) => (i % 9 === 0 ? `<h2 id="h${i}">Section ${i}</h2>` : '') + `<p id="p${i}">P${i} ${paragraph(i)}</p>`).join('') + '</div>'

const server = createServer((request, response) => {
  const url = new URL(request.url, origin)
  if (url.pathname === '/client.js') { response.setHeader('Content-Type', 'text/javascript'); response.end(client); return }
  if (/^\/fonts\/(playfair-display-latin(-ext)?\.woff2|source-serif-pro-(400|700)-normal\.woff)$/.test(url.pathname)) {
    response.setHeader('Content-Type', 'font/woff'); response.end(readFileSync(resolve(web, 'public', url.pathname.slice(1)))); return
  }
  response.setHeader('Content-Type', 'text/html; charset=utf-8')
  response.end(`<!doctype html><html data-slax-theme="light" class="light"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Reflow anchor regression</title><style>${css}body{margin:0;background:var(--slax-background);color:var(--slax-text)}.topbar{position:fixed;inset:0 0 auto;height:var(--slax-header-h-snapshot);background:var(--slax-bg);z-index:5}</style><div class="topbar"></div><div id="anchor-host" hidden></div><div class="snapshot-detail-layout" ${id}><main class="snapshot-content" ${id}><div class="bookmark-article snapshot default" ${id}><div class="article-detail article-body default" ${id}><div class="html-text" ${id}>${body}</div></div></div></main></div><script type="module" src="/client.js"></script></html>`)
})
server.listen(port, '127.0.0.1', () => console.log('Reflow anchor fixture: ' + origin + '/'))