import type { Plugin } from 'vite'

const workerHelpers = /,this\._isSameOrigin=.+?,this\._createCDNWrapper=.+?(?=\}constructor\(\{name:)/
const workerInitializer = /#l\(\)\{if\(PDFWorker\.#a\|\|PDFWorker\.#d\)\{this\.#u\(\);return\}let\{workerSrc:e\}=PDFWorker;.+?(?=#u\(\)\{)/
const iccWasmLoader = /static setOptions\(\{useWasm:e,useWorkerFetch:t,wasmUrl:n\}\)\{.+?\}static get isUsable\(\)\{.+?qcms_bg\.wasm.+?(?=\},Te=class CmykICCBasedCS)/
const wasmUrlOption = 'getFactoryUrlProp(e.wasmUrl)'
const wasmFetchCase = 'case`standardFontDataUrl`:case`wasmUrl`:break;'

export default function localPdfWorker(): Plugin {
  return {
    name: 'slax-local-pdf-worker',
    enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/unpdf/dist/pdfjs.mjs')) return

      // unpdf 1.8.1 always selects the embedded handler. Remove the external worker branch from the shipped code.
      if (!code.includes('static#a=!0;') || !code.includes('__pdfjsWorker__.WorkerMessageHandler') ||
          !workerHelpers.test(code) || !workerInitializer.test(code)) {
        this.error('Review the bundled unpdf worker code before building the Extension.')
      }

      // Metadata parsing does not use a WASM URL. Remove the decoder's URL loader and binary fetch route.
      if (!iccWasmLoader.test(code) || !code.includes(wasmUrlOption) || !code.includes(wasmFetchCase)) {
        this.error('Review the bundled unpdf WASM loaders before building the Extension.')
      }

      return code
        .replace(workerHelpers, '')
        .replace(workerInitializer, '#l(){this.#u()}')
        .replace(iccWasmLoader, 'static setOptions(){}static get isUsable(){return!1}')
        .replace(wasmUrlOption, 'null')
        .replace(wasmFetchCase, 'case`standardFontDataUrl`:break;')
    }
  }
}
