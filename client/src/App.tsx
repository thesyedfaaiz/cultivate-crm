import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { GuestRoute } from './components/GuestRoute'
import { ProtectedRoute, StaffRoute, PortalRoute } from './components/ProtectedRoute'
import { RequireAccess } from './components/RequireAccess'
import { ThemeProvider } from './components/theme/ThemeProvider'
import { LoadingState } from './components/ui'
import { AppLayout } from './layouts/AppLayout'
import { PortalLayout } from './layouts/PortalLayout'
import { PortalHomePage } from './pages/portal/PortalHomePage'
import { PortalProjectPage } from './pages/portal/PortalProjectPage'
import { PortalLibraryPage } from './pages/portal/PortalLibraryPage'
import { AcceptInvitePage } from './pages/auth/AcceptInvitePage'
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage'
import { LoginPage } from './pages/auth/LoginPage'
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage'
import { MaterialsPage } from './pages/catalog/MaterialsPage'
import { ServiceFormPage } from './pages/catalog/ServiceFormPage'
import { ServicesPage } from './pages/catalog/ServicesPage'
import { PartnerFormPage } from './pages/catalog/PartnerFormPage'
import { PartnersPage } from './pages/catalog/PartnersPage'
import { VendorFormPage } from './pages/catalog/VendorFormPage'
import { VendorsPage } from './pages/catalog/VendorsPage'
import { ClientDetailPage } from './pages/clients/ClientDetailPage'
import { ClientsPage } from './pages/clients/ClientsPage'
import { DrawingsPage } from './pages/drawings/DrawingsPage'
import { HomePage } from './pages/HomePage'
import { ContractDetailPage } from './pages/contracts/ContractDetailPage'
import { ContractsPage } from './pages/contracts/ContractsPage'
import { ProjectDetailPage } from './pages/projects/ProjectDetailPage'
import { MessagesPage } from './pages/messages/MessagesPage'
import { ProjectsPage } from './pages/projects/ProjectsPage'
import { FinancePage } from './pages/finance/FinancePage'
import { QuoteBuilderPage } from './pages/quotes/QuoteBuilderPage'
import { QuotePreviewPage } from './pages/quotes/QuotePreviewPage'
import { QuotesPage } from './pages/quotes/QuotesPage'
import { ApprovalLimitsPage } from './pages/settings/ApprovalLimitsPage'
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
            <Route path="/signup" element={<Navigate to="/login" replace />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
          </Route>

          <Route path="/accept-invite" element={<AcceptInvitePage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<PortalRoute />}>
              <Route path="/portal" element={<PortalLayout />}>
                <Route index element={<PortalHomePage />} />
                <Route path="projects" element={<PortalHomePage projectsOnly />} />
                <Route path="documents" element={<PortalLibraryPage kind="documents" />} />
                <Route path="drawings" element={<Navigate to="/portal" replace />} />
                <Route path="payments" element={<PortalLibraryPage kind="payments" />} />
                <Route path="projects/:projectId/*" element={<PortalProjectPage />} />
              </Route>
            </Route>
            <Route element={<StaffRoute />}>
            <Route path="/app" element={<AppLayout />}>
              <Route
                index
                element={
                  <RequireAccess permission="dashboard.grid" title="Dashboard">
                    <HomePage />
                  </RequireAccess>
                }
              />
              <Route
                path="clients"
                element={
                  <RequireAccess permission="clients.view" title="Clients">
                    <ClientsPage />
                  </RequireAccess>
                }
              />
              <Route
                path="clients/:clientId"
                element={
                  <RequireAccess permission="clients.view" title="Client">
                    <ClientDetailPage />
                  </RequireAccess>
                }
              />
              <Route
                path="services"
                element={
                  <RequireAccess permission="catalog.view" title="Services">
                    <ServicesPage />
                  </RequireAccess>
                }
              />
              <Route
                path="services/new"
                element={
                  <RequireAccess permission="catalog.manage" title="Service">
                    <ServiceFormPage />
                  </RequireAccess>
                }
              />
              <Route
                path="services/:serviceId"
                element={
                  <RequireAccess permission="catalog.manage" title="Service">
                    <ServiceFormPage />
                  </RequireAccess>
                }
              />
              <Route
                path="materials"
                element={
                  <RequireAccess permission="catalog.view" title="Materials">
                    <MaterialsPage />
                  </RequireAccess>
                }
              />
              <Route
                path="vendors"
                element={
                  <RequireAccess permission="vendors.view" title="Vendors">
                    <VendorsPage />
                  </RequireAccess>
                }
              />
              <Route
                path="vendors/new"
                element={
                  <RequireAccess permission="vendors.manage" title="Vendor">
                    <VendorFormPage />
                  </RequireAccess>
                }
              />
              <Route
                path="vendors/:vendorId"
                element={
                  <RequireAccess anyOf={['vendors.view', 'vendors.manage']} title="Vendor">
                    <VendorFormPage />
                  </RequireAccess>
                }
              />
              <Route
                path="partners"
                element={
                  <RequireAccess permission="partners.view" title="Partners">
                    <PartnersPage />
                  </RequireAccess>
                }
              />
              <Route
                path="partners/new"
                element={
                  <RequireAccess permission="partners.manage" title="Partner">
                    <PartnerFormPage />
                  </RequireAccess>
                }
              />
              <Route
                path="partners/:partnerId"
                element={
                  <RequireAccess permission="partners.manage" title="Partner">
                    <PartnerFormPage />
                  </RequireAccess>
                }
              />
              <Route
                path="finance"
                element={
                  <RequireAccess permission="payments.view" title="Finance">
                    <FinancePage />
                  </RequireAccess>
                }
              />
              <Route
                path="quotes"
                element={
                  <RequireAccess permission="quotes.view" title="Quotes">
                    <QuotesPage />
                  </RequireAccess>
                }
              />
              <Route
                path="quotes/new"
                element={
                  <RequireAccess anyOf={['quotes.create', 'quotes.update']} title="Quote">
                    <QuoteBuilderPage />
                  </RequireAccess>
                }
              />
              <Route
                path="quotes/:quoteId/preview"
                element={
                  <RequireAccess permission="quotes.view" title="Quote preview">
                    <QuotePreviewPage />
                  </RequireAccess>
                }
              />
              <Route
                path="quotes/:quoteId"
                element={
                  <RequireAccess anyOf={['quotes.create', 'quotes.update']} title="Quote">
                    <QuoteBuilderPage />
                  </RequireAccess>
                }
              />
              <Route
                path="contracts"
                element={
                  <RequireAccess permission="contracts.view" title="Contracts">
                    <ContractsPage />
                  </RequireAccess>
                }
              />
              <Route
                path="contracts/:contractId"
                element={
                  <RequireAccess permission="contracts.view" title="Contract">
                    <ContractDetailPage />
                  </RequireAccess>
                }
              />
              <Route
                path="design"
                element={
                  <RequireAccess permission="drawings.view" title="Design & approval">
                    <DrawingsPage />
                  </RequireAccess>
                }
              />
              <Route path="drawings" element={<Navigate to="/app/design" replace />} />
              <Route
                path="projects"
                element={
                  <RequireAccess permission="projects.view" title="Projects">
                    <ProjectsPage />
                  </RequireAccess>
                }
              />
              <Route
                path="projects/:projectId"
                element={
                  <RequireAccess permission="projects.view" title="Project">
                    <ProjectDetailPage />
                  </RequireAccess>
                }
              />
              <Route
                path="messages"
                element={
                  <RequireAccess permission="communications.view" title="Messages">
                    <MessagesPage />
                  </RequireAccess>
                }
              />
              <Route
                path="settings/company"
                element={
                  <RequireAccess permission="settings.view" title="Company">
                    <CompanySettingsPage />
                  </RequireAccess>
                }
              />
              <Route
                path="settings/locations"
                element={
                  <RequireAccess permission="locations.manage" title="Office locations">
                    <LocationsPage />
                  </RequireAccess>
                }
              />
              <Route
                path="settings/users"
                element={
                  <RequireAccess permission="users.view" title="Users">
                    <UsersPage />
                  </RequireAccess>
                }
              />
              <Route
                path="settings/roles"
                element={
                  <RequireAccess permission="roles.view" title="Roles">
                    <RolesPage />
                  </RequireAccess>
                }
              />
              <Route
                path="settings/approval-limits"
                element={
                  <RequireAccess permission="approval_limits.manage" title="Approval limits">
                    <ApprovalLimitsPage />
                  </RequireAccess>
                }
              />
              <Route
                path="settings/approvals"
                element={
                  <RequireAccess permission="approvals.view" title="Approvals">
                    <ApprovalsPage />
                  </RequireAccess>
                }
              />
              <Route
                path="settings/audit"
                element={
                  <RequireAccess permission="audit.view" title="Audit Log">
                    <AuditPage />
                  </RequireAccess>
                }
              />
            </Route>
            </Route>
          </Route>

          <Route path="/" element={<HomeRedirect />} />
          <Route path="*" element={<HomeRedirect />} />
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  )
}

function HomeRedirect() {
  const memberKind = useAuthStore((state) => state.membership?.memberKind)
  return <Navigate to={memberKind === 'client' ? '/portal' : '/app'} replace />
}
