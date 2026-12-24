import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { LoadingState } from './ui'
import { useAuthStore } from '../store/authStore'

export function ProtectedRoute() {
  const bootstrapped = useAuthStore((state) => state.bootstrapped)
  const user = useAuthStore((state) => state.user)
  const location = useLocation()

  if (!bootstrapped) {
    return <LoadingState label="Loading session…" />
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  return <Outlet />
}

export function StaffRoute() {
  const memberKind = useAuthStore((state) => state.membership?.memberKind)
  return memberKind === 'client' ? <Navigate to="/portal" replace /> : <Outlet />
}

export function PortalRoute() {
  const memberKind = useAuthStore((state) => state.membership?.memberKind)
  return memberKind === 'client' ? <Outlet /> : <Navigate to="/app" replace />
}
