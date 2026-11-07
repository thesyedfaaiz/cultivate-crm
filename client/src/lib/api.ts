import axios, { type AxiosError } from 'axios'
import type { SessionPayload } from '../types/auth'

const API_URL = import.meta.env.VITE_API_URL || '/api'

export const api = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})

let accessToken: string | null = null
let organizationId: string | null = null
let refreshPromise: Promise<string | null> | null = null

export function setAccessToken(token: string | null) {
  accessToken = token
}

export function setOrganizationId(id: string | null) {
  organizationId = id
}

export function getOrganizationId() {
  return organizationId
}

api.interceptors.request.use((config) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`
  }
  if (organizationId) {
    config.headers['x-organization-id'] = organizationId
  }
  return config
})

async function refreshAccessToken(): Promise<string | null> {
  try {
    const { data } = await axios.post<{ success: boolean; data: SessionPayload }>(
      `${API_URL}/auth/refresh`,
      {},
      { withCredentials: true },
    )
    const token = data.data.accessToken ?? null
    setAccessToken(token)
    if (data.data.organization?.id) {
      setOrganizationId(data.data.organization.id)
    }
    return token
  } catch {
    setAccessToken(null)
    return null
  }
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const original = error.config
    if (!original || error.response?.status !== 401) {
      return Promise.reject(error)
    }
    if (original.url?.includes('/auth/login') || original.url?.includes('/auth/refresh')) {
      return Promise.reject(error)
    }
    if (!refreshPromise) {
      refreshPromise = refreshAccessToken().finally(() => {
        refreshPromise = null
      })
    }
    const token = await refreshPromise
    if (!token) {
      return Promise.reject(error)
    }
    original.headers.Authorization = `Bearer ${token}`
    return api.request(original)
  },
)

export { formatApiErrorMessage, parseApiError } from './apiError'
import { formatApiErrorMessage as formatError } from './apiError'

/** Prefer useFormErrors for forms; this stays for simple banners / auth store. */
export function getErrorMessage(error: unknown, fallback = 'Something went wrong') {
  return formatError(error, fallback)
}
