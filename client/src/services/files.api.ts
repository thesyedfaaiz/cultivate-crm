import { api } from '../lib/api'
import type { FilesService } from './files.types'

const openCache = new Map<string, Promise<Blob>>()

export const filesApi: FilesService = {
  async open(fileId: string) {
    const cached = openCache.get(fileId)
    if (cached) return cached
    const pending = api
      .get<Blob>(`/files/${fileId}`, { responseType: 'blob' })
      .then((response) => response.data)
      .catch((error: unknown) => {
        openCache.delete(fileId)
        throw error
      })
    openCache.set(fileId, pending)
    return pending
  },
}
