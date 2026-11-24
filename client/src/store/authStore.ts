import { create } from 'zustand'
import { api, getErrorMessage, setAccessToken, setOrganizationId } from '../lib/api'
import type {
  AuthLocation,
  AuthMembership,
  AuthOrganization,
  AuthOrgMembership,
  AuthUser,
  PermissionGrant,
  SessionPayload,
} from '../types/auth'

interface AuthState {
  user: AuthUser | null
  organization: AuthOrganization | null
  membership: AuthMembership | null
  permissions: PermissionGrant[]
  locations: AuthLocation[]
  memberships: AuthOrgMembership[]
  accessToken: string | null
  bootstrapped: boolean
  loading: boolean
  error: string | null
  applySession: (session: SessionPayload) => void
  clearSession: () => void
  bootstrap: () => Promise<void>
  signup: (payload: Record<string, unknown>) => Promise<void>
  login: (payload: { email: string; password: string }) => Promise<void>
  logout: () => Promise<void>
  switchOrganization: (organizationId: string) => Promise<void>
  patchOrganization: (patch: Partial<AuthOrganization>) => void
  hasPermission: (key: string) => boolean
}

function apply(session: SessionPayload) {
  setAccessToken(session.accessToken ?? null)
  setOrganizationId(session.organization?.id ?? null)
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  organization: null,
  membership: null,
  permissions: [],
  locations: [],
  memberships: [],
  accessToken: null,
  bootstrapped: false,
  loading: false,
  error: null,

  applySession: (session) => {
    apply(session)
    set({
      user: session.user,
      organization: session.organization,
      membership: session.membership,
      permissions: session.permissions,
      locations: session.locations,
      memberships: session.memberships,
      accessToken: session.accessToken ?? null,
      error: null,
      bootstrapped: true,
    })
  },

  clearSession: () => {
    setAccessToken(null)
    setOrganizationId(null)
    set({
      user: null,
      organization: null,
      membership: null,
      permissions: [],
      locations: [],
      memberships: [],
      accessToken: null,
      error: null,
      bootstrapped: true,
    })
  },

  bootstrap: async () => {
    try {
      const { data } = await api.post<{ success: boolean; data: SessionPayload }>('/auth/refresh')
      get().applySession(data.data)
    } catch {
      get().clearSession()
    }
  },

  signup: async (payload) => {
    set({ loading: true, error: null })
    try {
      const { data } = await api.post<{ success: boolean; data: SessionPayload }>(
        '/auth/signup',
        payload,
      )
      get().applySession(data.data)
    } catch (error) {
      set({ error: getErrorMessage(error, 'Signup failed') })
      throw error
    } finally {
      set({ loading: false })
    }
  },

  login: async (payload) => {
    set({ loading: true, error: null })
    try {
      const { data } = await api.post<{ success: boolean; data: SessionPayload }>(
        '/auth/login',
        payload,
      )
      get().applySession(data.data)
    } catch (error) {
      set({ error: getErrorMessage(error, 'Login failed') })
      throw error
    } finally {
      set({ loading: false })
    }
  },

  logout: async () => {
    try {
      await api.post('/auth/logout')
    } finally {
      get().clearSession()
    }
  },

  switchOrganization: async (organizationId) => {
    const { data } = await api.post<{ success: boolean; data: SessionPayload }>(
      '/auth/switch-organization',
      { organizationId },
    )
    // Keep current access token; just swap org context and permissions.
    get().applySession({
      ...data.data,
      accessToken: get().accessToken ?? undefined,
    })
    setOrganizationId(organizationId)
  },

  patchOrganization: (patch) => {
    const current = get().organization
    if (!current) return
    set({ organization: { ...current, ...patch } })
  },

  hasPermission: (key) => get().permissions.some((item) => item.permissionKey === key),
}))
