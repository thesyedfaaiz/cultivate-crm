import { api } from '../lib/api'
import type { FilesService } from './files.types'

export const filesApi: FilesService = {
  async open(fileId: string) {
    const response = await api.get<Blob>(`/files/${fileId}`, { responseType: 'blob' })
    return response.data
  },
}
