import { readerAssets } from './embedded.generated.ts'
import {rewriteReaderImageTransports} from './image-transports.ts'
import {READER_CSP} from './security.ts'
import {mobileColors, mobileNightColors as night} from '../theme/index.ts'
import type {ReaderAppearance} from './appearance.ts'

export interface ReaderDocumentOptions {
  pageId: string
  platform: 'android' | 'ios'
  rewriteImageTransports?: boolean
  imageProxyOrigins?: string[]
  /** Debug fixture commands require a validated native fixture cache scope. */
  controlledFixture?: boolean
  /** Gated debug observer only: passive counts without DOM commands or user data. */
  observeInput?: boolean
  /** The app locale, used only for in-document labels such as the failed-image retry hint. */
  locale?: 'zh' | 'en'
  appearance?: ReaderAppearance
  nightMode?: boolean
}

/** JSON is embedded as script source, never interpolated as a template literal. */
export function scriptJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
}

const CONTENT_MARKER = '{{CONTENT}}'
const CONFIGURATION_MARKER = '__SLAX_READER_CONFIGURATION__'
const constantMarkers: Record<string, string> = {
  '{{RESET-CSS}}': readerAssets.resetCss,
  '{{ARTICLE-CSS}}': readerAssets.articleCss,
  '{{MARK-CSS}}': readerAssets.markCss,
  '{{BOTTOM-LINE-CSS}}': readerAssets.bottomLineCss,
  '{{WEBVIEW-BRIGDE-JS}}': readerAssets.bridgeJs,
}
// Built once per module: the article (and its own literal markers) is never re-scanned for template markers.
const [templateHead, ...templateTail] = readerAssets.template.split(CONTENT_MARKER)
  .map(part => part.replace(/\{\{(?:RESET-CSS|ARTICLE-CSS|MARK-CSS|BOTTOM-LINE-CSS|WEBVIEW-BRIGDE-JS)\}\}/g, marker => constantMarkers[marker]!))
const headAt = templateHead!.indexOf('<head>') + '<head>'.length
const configurationAt = readerAssets.nativeHostJs.indexOf(CONFIGURATION_MARKER)
const documentPrefix = `${templateHead!.slice(0, headAt)}<meta http-equiv="Content-Security-Policy" content="${READER_CSP}"><meta name="referrer" content="strict-origin-when-cross-origin"><style>:root{caret-color:${mobileColors.textSelection.slice(0, 7)}}</style>\n<script>${readerAssets.nativeHostJs.slice(0, configurationAt)}`
const nightDocumentPrefix = documentPrefix.replace(/<html\b/, '<html data-reader-night')
// Mobile presentation overrides follow the pinned source CSS without changing the shared assets.
const presentationCss = `<style data-slax-mobile-presentation>
table{width:100%}
table.slax-table-fit{display:table}
[data-reader-size="small"]{--reader-text-scale:0.875}
[data-reader-size="large"]{--reader-text-scale:1.125}
[data-reader-size], [data-reader-size] :is(div,section,article,p,li,blockquote,figure,figcaption,td,th,dt,dd,summary,h6):not(pre *,code *){
  font-size:calc(16px * var(--reader-text-scale));
  line-height:1.75;
}
body > div:first-child[data-reader-size] span:not(.katex, .katex span, pre span, code span){font-size:inherit;line-height:inherit}
[data-reader-size] :is(h1,h2,h3,h4,h5){line-height:1.5}
[data-reader-size] h1{font-size:calc(24px * var(--reader-text-scale))}
[data-reader-size] :is(h2,h3,h4,h5){font-size:calc(20px * var(--reader-text-scale))}
[data-reader-size] table{font-size:calc(16px * var(--reader-text-scale))}
[data-reader-size] table caption{font-size:calc(12px * var(--reader-text-scale))}
[data-reader-size] blockquote{line-height:calc(24px * var(--reader-text-scale))}
[data-reader-typeface="serif"]{--reader-typeface:Georgia,"Songti SC","Noto Serif CJK SC",serif}
[data-reader-typeface="sans-serif"]{--reader-typeface:system-ui,"PingFang SC","Noto Sans CJK SC",sans-serif}
[data-reader-typeface], [data-reader-typeface] :is(div,section,article,p,a,span,strong,em,b,i,u,s,li,blockquote,figure,figcaption,h1,h2,h3,h4,h5,h6,td,th,caption,dt,dd,summary,slax-mark):not(.katex, .katex *, pre *, code *, kbd *, samp *){
  font-family:var(--reader-typeface);
}
[data-reader-typeface] :is(code,kbd,samp){font-family:"Courier New",Courier,monospace}
:root{--slax-mark-border-color:${mobileColors.markStroke};--slax-mark-border-color-alpha:${mobileColors.markStroke}}
::selection{background:${mobileColors.textSelection}}
slax-mark{-webkit-tap-highlight-color:${mobileColors.textSelection}}
.slax-yt-cue-time{border-color:rgba(22,185,152,0.5);background:rgba(22,185,152,0.16);color:${mobileColors.accent}}
.slax-yt-cue-time:active{background:rgba(22,185,152,0.32)}
:root[data-reader-night]{--slax-mark-highlight-bg:${night.markHighlight};--slax-reader-fg:${night.bodyText};color-scheme:dark;-webkit-color-scheme:dark;background-color:${night.readerBackground} !important}
[data-reader-night] :is(h1,h2,h3,h4,h5,h6){--slax-reader-fg:${night.text}}
[data-reader-night] :is(figcaption,caption,blockquote){--slax-reader-fg:${night.secondaryText}}
[data-reader-night] :is(a,.slax-yt-cue-time){--slax-reader-fg:${night.link}}
[data-reader-night] :is(body,article,section,div,p,span,strong,b,em,i,ul,ol,li,dl,dt,dd,table,thead,tbody,tr,th,td,pre,code,kbd,samp,summary,slax-mark,h1,h2,h3,h4,h5,h6,figcaption,caption,blockquote,a,.slax-yt-cue-time):not(.katex,.katex *){
  color:var(--slax-reader-fg) !important;
}
[data-reader-night] :is(body,article,section,div,p,span,table,thead,tbody,tr,th,td):is([style*="background-color" i],[style*="background:" i],[bgcolor]){background-color:transparent !important}
[data-reader-night] :is(table,thead,th,td,hr,blockquote){border-color:${night.border}}
[data-reader-night] :is(table,pre,code,kbd,samp){background-color:${night.surface} !important}
[data-reader-night] .quote-tweet-container .quote-tweet .quote-header .quote-title{color:${night.text} !important}
[data-reader-night] .quote-tweet-container:hover{background-color:${night.surface}}
[data-reader-night] :is(iframe,video,audio){color-scheme:light}
</style>`
const documentHostSuffix = `${readerAssets.nativeHostJs.slice(configurationAt + CONFIGURATION_MARKER.length)}</script>${templateHead!.slice(headAt).replace('</head>', `${presentationCss}</head>`)}`

export function composeReaderDocument(html: string, options: ReaderDocumentOptions): string {
  const content = rewriteReaderImageTransports(html, undefined, options.imageProxyOrigins)
  return (options.nightMode ? nightDocumentPrefix : documentPrefix) + scriptJson(options) + documentHostSuffix + content + templateTail.join(content)
}

export function composeReaderError(title: string, reason: string, detail: string): string {
  const escape = (value: string) => value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]!))
  const replacements: Record<string, string> = {
    '{{BACKGROUND}}': readerAssets.errorImageBase64,
    '{{TITLE}}': `<center>${escape(title)}</center>`, '{{REASON}}': `<center>${escape(reason)}</center>`, '{{DETAIL}}': `<center>${escape(detail)}</center>`,
  }
  return readerAssets.errorTemplate.replace(/\{\{(?:BACKGROUND|TITLE|REASON|DETAIL)\}\}/g, marker => replacements[marker]!)
}
