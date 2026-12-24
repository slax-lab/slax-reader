// The viewer module reads globalThis.pdfjsLib at evaluation time.
async function loadRuntime() {
  const [api, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')
  ])
  api.GlobalWorkerOptions.workerSrc = worker.default
  const components = await import('pdfjs-dist/web/pdf_viewer.mjs')
  return { api, components }
}

let pending: ReturnType<typeof loadRuntime> | undefined

export function preparePdfRuntime() {
  return pending ??= loadRuntime().catch(error => { pending = undefined; throw error })
}
