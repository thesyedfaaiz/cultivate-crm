import { DashboardPage } from './DashboardPage'
import { DesignerDashboard, ReviewerDashboard } from './drawings/DesignDashboards'
import { designHomeKind } from '../lib/designAccess'
import { useAuthStore } from '../store/authStore'

export function HomePage() {
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const kind = designHomeKind(hasPermission)
  if (kind === 'reviewer') return <ReviewerDashboard />
  if (kind === 'designer') return <DesignerDashboard />
  return <DashboardPage />
}
