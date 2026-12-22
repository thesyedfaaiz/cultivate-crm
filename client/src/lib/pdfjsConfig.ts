import * as pdfjs from 'pdfjs-dist'
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker

function pdfAssetRoot() {
  const base = import.meta.env.BASE_URL || '/'
  return `${base}pdfjs/`
}

export function pdfDocumentOptions(data: ArrayBuffer) {
  const root = pdfAssetRoot()
  const bytes = new Uint8Array(data.slice(0))
  return {
    data: bytes,
    standardFontDataUrl: `${root}standard_fonts/`,
    cMapUrl: `${root}cmaps/`,
    cMapPacked: true,
  } as const
}

export { pdfjs }