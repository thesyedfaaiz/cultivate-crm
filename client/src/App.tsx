import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { GuestRoute } from './components/GuestRoute'
import { ProtectedRoute } from './components/ProtectedRoute'
import { ThemeProvider } from './components/theme/ThemeProvider'
import { LoadingState } from './components/ui'
import { AppLayout } from './layouts/AppLayout'
import { AcceptInvitePage } from './pages/auth/AcceptInvitePage'
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage'
import { LoginPage } from './pages/auth/LoginPage'
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage'
import { SignupPage } from './pages/auth/SignupPage'
import { ServicesPage } from './pages/catalog/ServicesPage'
import { ClientDetailPage } from './pages/clients/ClientDetailPage'
import { ClientsPage } from './pages/clients/ClientsPage'
import { DashboardPage } from './pages/DashboardPage'
import { ContractDetailPage } from './pages/contracts/ContractDetailPage'
import { ContractsPage } from './pages/contracts/ContractsPage'
import { ProjectDetailPage } from './pages/projects/ProjectDetailPage'
import { ProjectsPage } from './pages/projects/ProjectsPage'
import { QuoteBuilderPage } from './pages/quotes/QuoteBuilderPage'
import { QuotesPage } from './pages/quotes/QuotesPage'
import { ApprovalsPage } from './pages/settings/ApprovalsPage'
import { AuditPage } from './pages/settings/AuditPage'
import { CompanySettingsPage } from './pages/settings/CompanySettingsPage'
import { LocationsPage } from './pages/settings/LocationsPage'
import { RolesPage } from './pages/settings/RolesPage'
import { UsersPage } from './pages/settings/UsersPage'
import { useAuthStore } from './store/authStore'

export default function App() {
  const bootstrap = useAuthStore((state) => state.bootstrap)
  const bootstrapped = useAuthStore((state) => state.bootstrapped)

  useEffect(() => {
    void bootstrap()
  }, [bootstrap])

  if (!bootstrapped) {
    return (
      <ThemeProvider>
        <LoadingState label="Starting Cultivate CRM…" />
      </ThemeProvider>
    )
  }

  return (
    <ThemeProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<GuestRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/accept-invite" element={<AcceptInvitePage />} />
          </Route>

          <Route element={<ProtectedRoute />}>
            <Route path="/app" element={<AppLayout />}>
              <Route index element={<DashboardPage />} />
              <Route path="clients" element={<ClientsPage />} />
              <Route path="clients/:clientId" element={<ClientDetailPage />} />
              <Route path="services" element={<ServicesPage />} />
              <Route path="quotes" element={<QuotesPage />} />
              <Route path="quotes/new" element={<QuoteBuilderPage />} />
              <Route path="quotes/:quoteId" element={<QuoteBuilderPage />} />
              <Route path="contracts" element={<ContractsPage />} />
              <Route path="contracts/:contractId" element={<ContractDetailPage />} />
              <Route path="projects" element={<ProjectsPage />} />
              <Route path="projects/:projectId" element={<ProjectDetailPage />} />
              <Route path="settings/company" element={<CompanySettingsPage />} />
              <Route path="settings/locations" element={<LocationsPage />} />
              <Route path="settings/users" element={<UsersPage />} />
              <Route path="settings/roles" element={<RolesPage />} />
              <Route path="settings/approvals" element={<ApprovalsPage />} />
              <Route path="settings/audit" element={<AuditPage />} />
            </Route>
          </Route>

          <Route path="/" element={<Navigate to="/app" replace />} />
          <Route path="*" element={<Navigate to="/app" replace />} />
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  )
}
