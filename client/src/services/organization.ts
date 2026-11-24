import { organizationApi } from './organization.api'
import type { OrganizationService } from './organization.types'

/** Company profile, branding, and locations are stored for the signed-in company. */
export const organizationService: OrganizationService = organizationApi
