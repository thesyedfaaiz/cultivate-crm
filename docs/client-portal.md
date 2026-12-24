# Client portal v1

The portal is a read-only client workspace at `/portal`. It uses the same global user, JWT, refresh session, and organization membership stack as staff. A client membership has `memberKind: client`, one `clientId`, no staff locations, and the locked `client` role with only `portal.access`. A staff membership cannot use the client role. One email may be staff in one organization and client in another; within an organization, it cannot be both.

The client shell links to an overview, project hubs, and account-wide Documents and Payments pages. Each project overview links from its cards to dedicated progress, photos and videos, documents, contract, and payments pages. Those pages show the current section in the breadcrumb and provide a back link to the project overview; account-wide pages link back to the dashboard.

The portal dashboard and project overview follow the approved client layouts: four summary cards, project progress and payment visuals, a project table, upcoming milestones, recent media, and an expandable services table. The project payment panel lists the three latest client receipts and links to a page with the full project payment history. The approved mockup's invoice numbers and invoice download controls are deferred because the CRM does not yet have invoice records or invoice files; no invoice rows are generated from payment data.

## What a client sees

| Area | Client-visible fields | Staff-only fields |
| --- | --- | --- |
| Projects | Title, number, progress, target date, next milestone, warranty | Schedule status and slip, budget, service costs, assignees, journal and internal notes, punch list |
| Timeline | Service and stage names, status, due dates | Stage notes, assignees, task details |
| Contracts | Original/current sell value, approved change orders, attached files | Pending/rejected changes, approval workflow, internal notes |
| Payments | Contract value, received client payments, outstanding | Partner/vendor payments, costs, margins, payment notes |
| Media and documents | Stage photos/videos, all client documents, contract files | Unlinked uploaded files |
| Drawings | None | All drawing versions and files |

All portal queries derive `clientId` from the current active membership. They require the organization and non-deleted parent. Portal file reads use `/api/portal/files/:fileId` and check the current parent link and ownership before reading bytes. `/uploads` serves public organization brand assets only. A staff JWT cannot enter the portal; a client JWT cannot enter staff APIs.

## Staff onboarding

Owner, Admin and Project Manager receive `clients.portal_invite` after system-role reconciliation. On the client detail page, add an email and use **Portal access** to invite, resend, revoke, or disable access. Invitations expire in seven days. Resends have a one-minute cooldown. Accepting with an existing global account requires its current password. A disabled membership can be re-invited for the same client. A changed or deleted client record invalidates a pending invite. Portal sessions stop working as soon as the membership or user is disabled.

On deploy, the server runs `reconcileSystemRoles` at startup. The standalone command `server/src/scripts/syncSystemRoles.ts` can be used during a controlled rollout. No data rewrite is required for existing memberships or invites: their `memberKind` defaults to `staff`. The `client` role is seeded for new organizations and reconciled for existing ones.

## QA matrix

| Case | Expected |
| --- | --- |
| Invite, accept, log in | Client lands on `/portal`; reload keeps the selected organization |
| Staff membership in org A, client membership in org B | Workspace switch changes routes and permissions correctly |
| Already signed in to org A when opening org B invite | Invite can still be accepted with the existing account password |
| Client A requests Client B project/contract | 403 |
| Client A requests Client B file ID | 404, no bytes |
| Client requests `/api/projects`, `/api/files`, or `/app` | API 403; UI returns to portal |
| Staff requests `/api/portal` or `/portal` | API 403; UI returns to staff app |
| Project with staged services | Stored progress and first unfinished milestone by service/stage order |
| Open a project section from a card or direct URL | Breadcrumb shows dashboard, project, and section; back link returns to the project overview; no duplicate tab navigation |
| Recurring project | Recurring milestone, no stage board |
| Contract with pending and approved changes | Only approved change is listed; current value matches Finance |
| Stage media, all client documents, contract files | Render/open through portal file route |
| Drawing URL or drawing file requested from the portal | Redirects to the project/dashboard or returns 404; no file bytes |
| Project with more than three client payments | Overview shows the latest three; View all payments shows the full history |
| Partner/vendor payment recorded | Client receipt and outstanding totals unaffected |
| Disable membership or user | Existing portal access token denied on next request; refresh denied unless another active organization membership remains |

Automated TypeScript/build checks validate integration. The matrix above requires a connected test database and invited client/staff accounts for release sign-off. The screenshot script accepts `PORTAL_SCREENSHOT_EMAIL` and `PORTAL_SCREENSHOT_PASSWORD` for optional client-authenticated portal captures. The existing login path has no distributed rate limiter; add one at the edge or via a shared store before public rollout.
