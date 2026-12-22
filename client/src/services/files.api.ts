import { api } from '../lib/api'
import { bufferLooksLikePdf } from '../lib/pdfSniff'
import type { FilesService } from './files.types'

const openCache = new Map<string, Promise<Blob>>()

async function blobFromFileResponse(data: Blob) {
  const buffer = await data.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  if (bytes.length > 0 && bytes[0] === 0x7b) {
    try {
      const payload = JSON.parse(new TextDecoder().decode(bytes)) as {
        success?: boolean
        error?: { message?: string }
      }
      if (payload.success === false) {
        throw new Error(payload.error?.message || 'File could not be opened')
      }
    } catch (error) {
      if (error instanceof SyntaxError) {
        /* not a JSON error body */
      } else {
        throw error
      }
    }
  }
  let type = data.type
  if ((!type || type === 'application/octet-stream') && bufferLooksLikePdf(bytes)) {
    type = 'application/pdf'
  }
  return new Blob([buffer], { type: type || 'application/octet-stream' })
}

export const filesApi: FilesService = {
  async open(fileId: string) {
    const cached = openCache.get(fileId)
    if (cached) return cached.then((blob) => blob.slice())
    const pending = api
      .get<Blob>(`/files/${fileId}`, { responseType: 'blob' })
      .then((response) => blobFromFileResponse(response.data))
      .then((blob) => blob.slice())
      .catch((error: unknown) => {
        openCache.delete(fileId)
        throw error
      })
    openCache.set(fileId, pending)
    return pending
  },
}
