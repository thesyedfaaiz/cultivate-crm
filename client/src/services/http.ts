import type { AxiosRequestConfig } from 'axios'
import { api } from '../lib/api'

/** Every backend route answers with `{ success, data }`; services expose only `data`. */
interface Envelope<T> {
  success: boolean
  data: T
}

export async function get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const response = await api.get<Envelope<T>>(url, config)
  return response.data.data
}

export async function post<T>(url: string, body?: unknown): Promise<T> {
  const response = await api.post<Envelope<T>>(url, body)
  return response.data.data
}

export async function patch<T>(url: string, body?: unknown): Promise<T> {
  const response = await api.patch<Envelope<T>>(url, body)
  return response.data.data
}

export async function put<T>(url: string, body?: unknown): Promise<T> {
  const response = await api.put<Envelope<T>>(url, body)
  return response.data.data
}

export async function del<T>(url: string): Promise<T> {
  const response = await api.delete<Envelope<T>>(url)
  return response.data.data
}

/** Builds `?a=1&b=2`, skipping empty values. */
export function query(params: object) {
  const search = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return
    search.set(key, String(value))
  })
  const serialized = search.toString()
  return serialized ? `?${serialized}` : ''
}
