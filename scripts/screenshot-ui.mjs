import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { chromium } from 'playwright'

const root = path.resolve('..', '_ui_screenshots')
const base = 'http://localhost:5173'

const pages = [
  ['command-center', '/app'],
  ['clients', '/app/clients'],
  ['client-detail', '/app/clients/cli-harper-estate'],
  ['quotes', '/app/quotes'],
  ['quote-new', '/app/quotes/new'],
  ['quote-detail', '/app/quotes/qte-1041'],
  ['contracts', '/app/contracts'],
  ['contract-detail', '/app/contracts/ctr-2041'],
  ['projects', '/app/projects'],
  ['project-detail', '/app/projects/prj-3041'],
  ['messages', '/app/messages'],
  ['services', '/app/services'],
  ['service-new', '/app/services/new'],
  ['service-paver', '/app/services/svc-paver-patio'],
  ['materials', '/app/materials'],
  ['vendors', '/app/vendors'],
  ['vendor-new', '/app/vendors/new'],
  ['vendor-detail', '/app/vendors/ven-stone'],
  ['company', '/app/settings/company'],
  ['locations', '/app/settings/locations'],
  ['users', '/app/settings/users'],
  ['roles', '/app/settings/roles'],
  ['approval-limits', '/app/settings/approval-limits'],
  ['approvals', '/app/settings/approvals'],
  ['audit', '/app/settings/audit'],
]

async function settle(page) {
  await page.waitForTimeout(700)
}

async function shot(page, dir, name, fullPage = true) {
  await mkdir(dir, { recursive: true })
  const file = path.join(dir, `${name}.png`)
  await page.screenshot({ path: file, fullPage })
  console.log(name)
}

async function openButton(page, name) {
  const button = page.getByRole('button', { name }).first()
  await button.waitFor({ state: 'visible', timeout: 8000 })
  await button.click()
  await settle(page)
}

async function closeOverlay(page) {
  await page.keyboard.press('Escape')
  await settle(page)
}

async function safe(label, fn) {
  try {
    await fn()
  } catch (error) {
    console.log('skip', label, error instanceof Error ? error.message.split('\n')[0] : error)
  }
}

async function capture(theme) {
  const dir = path.join(root, theme)
  const browser = await chromium.launch({ headless: true })
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: theme,
  })
  await context.addInitScript((value) => {
    localStorage.setItem('cultivate-theme', value)
  }, theme)
  const page = await context.newPage()

  for (const [name, url] of pages) {
    await safe(name, async () => {
      await page.goto(base + url, { waitUntil: 'domcontentloaded', timeout: 30000 })
      await settle(page)
      await shot(page, dir, name)
    })
  }

  await safe('dashboard-analytical', async () => {
    await page.goto(base + '/app', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await openButton(page, 'Analytical')
    await shot(page, dir, 'command-center-analytical')
  })

  await safe('add-client', async () => {
    await page.goto(base + '/app/clients', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await openButton(page, 'Add client')
    await shot(page, dir, 'clients-add-drawer', false)
    await closeOverlay(page)
  })

  await safe('client-sections', async () => {
    await page.goto(base + '/app/clients/cli-harper-estate', { waitUntil: 'domcontentloaded' })
    await settle(page)
    for (const tab of ['Quotes', 'Contracts', 'Projects', 'Payments', 'Documents']) {
      await openButton(page, new RegExp(tab, 'i'))
      await shot(page, dir, `client-${tab.toLowerCase()}`)
    }
    await openButton(page, 'Edit profile')
    await shot(page, dir, 'client-edit-drawer', false)
    await closeOverlay(page)
    await openButton(page, 'Documents')
    await openButton(page, 'Add document')
    await shot(page, dir, 'client-add-document-drawer', false)
    await closeOverlay(page)
    await openButton(page, 'Payments')
    await openButton(page, 'Record payment')
    await shot(page, dir, 'client-record-payment-drawer', false)
    await closeOverlay(page)
  })

  await safe('quote-drawers', async () => {
    await page.goto(base + '/app/quotes/new', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await openButton(page, 'Add service')
    await shot(page, dir, 'quote-add-service-drawer', false)
    await closeOverlay(page)
    await openButton(page, 'Custom service')
    await shot(page, dir, 'quote-custom-line-drawer', false)
    await closeOverlay(page)
    await openButton(page, 'Stage line')
    await shot(page, dir, 'quote-stage-line-drawer', false)
    await closeOverlay(page)
  })

  await safe('contract-change-order', async () => {
    await page.goto(base + '/app/contracts/ctr-2041', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await openButton(page, 'Change orders')
    await shot(page, dir, 'contract-change-orders')
    await openButton(page, 'Add change order')
    await shot(page, dir, 'contract-change-order-drawer', false)
    await closeOverlay(page)
  })

  await safe('project-drawers', async () => {
    await page.goto(base + '/app/projects/prj-3041', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await openButton(page, 'Stages')
    await shot(page, dir, 'project-stages')
    await openButton(page, 'Add stage')
    await shot(page, dir, 'project-add-stage-drawer', false)
    await closeOverlay(page)
    await page.locator('table tbody tr').first().click()
    await settle(page)
    await shot(page, dir, 'project-stage-drawer', false)
    await closeOverlay(page)
    await page.getByRole('button', { name: /Actions for/ }).first().click()
    await settle(page)
    await shot(page, dir, 'project-stage-menu', false)
    await page.getByRole('button', { name: 'Close stage menu' }).click()
    await settle(page)
    await openButton(page, 'Punch list')
    await shot(page, dir, 'project-punch')
    await openButton(page, 'Add punch item')
    await shot(page, dir, 'project-add-punch-drawer', false)
    await closeOverlay(page)
  })

  await safe('messages-drawer', async () => {
    await page.goto(base + '/app/messages', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await openButton(page, 'Log')
    await shot(page, dir, 'messages-log')
    await openButton(page, 'Reminders')
    await shot(page, dir, 'messages-reminders')
    await openButton(page, 'Templates')
    await openButton(page, 'Edit Stage started')
    await shot(page, dir, 'messages-edit-drawer', false)
    await closeOverlay(page)
  })

  // Portal captures require an actual invited client account, separate from staff fixtures.
  if (process.env.PORTAL_SCREENSHOT_EMAIL && process.env.PORTAL_SCREENSHOT_PASSWORD) {
    await safe('portal', async () => {
      const portalContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: theme })
      try {
        await portalContext.addInitScript((value) => localStorage.setItem('cultivate-theme', value), theme)
        const portalPage = await portalContext.newPage()
        await portalPage.goto(base + '/login', { waitUntil: 'domcontentloaded' })
        await portalPage.getByPlaceholder('Email').fill(process.env.PORTAL_SCREENSHOT_EMAIL)
        await portalPage.getByPlaceholder('Password').fill(process.env.PORTAL_SCREENSHOT_PASSWORD)
        await openButton(portalPage, 'Log In')
        await portalPage.waitForURL('**/portal')
        await settle(portalPage)
        await shot(portalPage, dir, 'customer-portal')
        const projectHref = await portalPage.locator('a[href^="/portal/projects/"]').first().getAttribute('href')
        const projectId = projectHref?.match(/^\/portal\/projects\/([^/]+)/)?.[1]
        if (projectId) {
          const projectBase = `/portal/projects/${projectId}`
          await portalPage.goto(base + projectBase, { waitUntil: 'domcontentloaded' })
          await settle(portalPage)
          await shot(portalPage, dir, 'portal-project')
          for (const section of ['progress', 'photos', 'documents', 'contract', 'payments']) {
            await portalPage.goto(base + `${projectBase}/${section}`, { waitUntil: 'domcontentloaded' })
            await settle(portalPage)
            await shot(portalPage, dir, `portal-${section}`)
          }
        }
      } finally {
        await portalContext.close()
      }
    })
  }

  await safe('service-material-modal', async () => {
    await page.goto(base + '/app/services/svc-paver-patio', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await openButton(page, 'Add material')
    await shot(page, dir, 'service-add-material-modal', false)
    await closeOverlay(page)
  })

  await safe('material-drawer', async () => {
    await page.goto(base + '/app/materials', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await openButton(page, 'Add material')
    await shot(page, dir, 'materials-add-drawer', false)
    await closeOverlay(page)
  })

  await safe('vendor-rate-modal', async () => {
    await page.goto(base + '/app/vendors/ven-stone', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await openButton(page, 'Add material')
    await shot(page, dir, 'vendor-add-rate-modal', false)
    await closeOverlay(page)
  })

  await safe('company-tabs', async () => {
    await page.goto(base + '/app/settings/company', { waitUntil: 'domcontentloaded' })
    await settle(page)
    for (const tab of ['Office', 'Logo', 'Calculator', 'Company']) {
      await openButton(page, tab)
      await shot(page, dir, `company-${tab.toLowerCase()}`)
    }
    await openButton(page, 'Logo')
    await openButton(page, 'View')
    await shot(page, dir, 'company-view-logo-modal', false)
    await closeOverlay(page)
  })

  await safe('location-drawer', async () => {
    await page.goto(base + '/app/settings/locations', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await openButton(page, 'Add location')
    await shot(page, dir, 'locations-add-drawer', false)
    await closeOverlay(page)
  })

  await safe('invite-drawer', async () => {
    await page.goto(base + '/app/settings/users', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await openButton(page, 'Invite teammate')
    await shot(page, dir, 'users-invite-drawer', false)
    await closeOverlay(page)
  })

  await safe('role-drawer', async () => {
    await page.goto(base + '/app/settings/roles', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await openButton(page, 'Create role')
    await shot(page, dir, 'roles-create-drawer', false)
    await closeOverlay(page)
  })

  await safe('limit-drawer', async () => {
    await page.goto(base + '/app/settings/approval-limits', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await openButton(page, 'Add limit')
    await shot(page, dir, 'approval-limits-add-drawer', false)
    await closeOverlay(page)
  })

  await safe('edit-material', async () => {
    await page.goto(base + '/app/materials', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await page.locator('table tbody tr').first().click()
    await settle(page)
    await shot(page, dir, 'materials-edit-drawer', false)
    await closeOverlay(page)
  })

  await safe('edit-recipe', async () => {
    await page.goto(base + '/app/services/svc-paver-patio', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await page.getByRole('button', { name: /^Edit / }).first().click()
    await settle(page)
    await shot(page, dir, 'service-edit-material-modal', false)
    await closeOverlay(page)
  })

  await safe('edit-rate', async () => {
    await page.goto(base + '/app/vendors/ven-stone', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await page.getByRole('button', { name: /rate$/ }).first().click()
    await settle(page)
    await shot(page, dir, 'vendor-edit-rate-modal', false)
    await closeOverlay(page)
  })

  await safe('reject-approval', async () => {
    await page.goto(base + '/app/settings/approvals', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await page.getByRole('button', { name: 'Reject' }).first().click()
    await settle(page)
    await shot(page, dir, 'approvals-reject-modal', false)
    await closeOverlay(page)
  })

  await safe('sign-out', async () => {
    await page.goto(base + '/app', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await page.getByRole('button', { name: /Dana Reyes/ }).click()
    await settle(page)
    await shot(page, dir, 'profile-menu', false)
    await page.getByRole('menuitem', { name: 'Sign out' }).click()
    await settle(page)
    await shot(page, dir, 'sign-out-modal', false)
    await page.getByRole('dialog').getByRole('button', { name: 'Sign out' }).click()
    await page.waitForURL('**/login', { timeout: 10000 })
    await settle(page)
    await shot(page, dir, 'login')
    await page.goto(base + '/signup', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await shot(page, dir, 'signup')
    await page.goto(base + '/forgot-password', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await shot(page, dir, 'forgot-password')
    await page.goto(base + '/reset-password', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await shot(page, dir, 'reset-password')
    await page.goto(base + '/accept-invite', { waitUntil: 'domcontentloaded' })
    await settle(page)
    await shot(page, dir, 'accept-invite')
  })

  await browser.close()
}

const theme = process.argv[2]
if (theme !== 'light' && theme !== 'dark') {
  console.error('Pass light or dark')
  process.exit(1)
}
await capture(theme)
