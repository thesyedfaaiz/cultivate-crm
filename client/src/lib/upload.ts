import { api } from './api'

export async function postFile<T>(path: string, file: File, headers: Record<string, string> = {}) {
  const response = await api.post<{ success: boolean; data: T }>(path, file, {
    headers: {
      'Content-Type': file.type || 'application/octet-stream',
      'x-original-name': encodeURIComponent(file.name),
      ...headers,
    },
  })
  return response.data.data
}
