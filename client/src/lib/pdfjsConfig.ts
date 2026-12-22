import * as pdfjs from 'pdfjs-dist'
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker

const PDFJS_VERSION = '4.10.38'
const CDN_BASE = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${PDFJS_VERSION}/`

export function pdfDocumentOptions(data: ArrayBuffer) {
  return {
    data: new Uint8Array(data),
    standardFontDataUrl: `${CDN_BASE}standard_fonts/`,
    cMapUrl: `${CDN_BASE}cmaps/`,
    cMapPacked: true,
  } as const
}

export { pdfjs }