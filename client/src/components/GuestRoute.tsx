import { Navigate, Outlet } from 'react-router-dom'
import { LoadingState } from './ui'
import { useAuthStore } from '../store/authStore'

export function GuestRoute() {
  const bootstrapped = useAuthStore((state) => state.bootstrapped)
  const user = useAuthStore((state) => state.user)

  if (!bootstrapped) {
    return <LoadingState label="Loading session…" />
  }

  if (user) {
    return <Navigate to="/app" replace />
  }

  return <Outlet />
}
