import { useEffect } from 'react'
import { mediaUrl } from '../../lib/media'

const PRODUCT_ICON = '/favicon.png'

/**
 * Uses the company logo as the browser icon. With no logo, the link is removed
 * so the browser shows its own icon. Leaving the app restores the product icon.
 */
export function useCompanyFavicon(logoUrl?: string | null) {
  useEffect(() => {
    const selector = 'link[rel="icon"]'
    const existing = document.querySelector<HTMLLinkElement>(selector)
    const snapshot = {
      href: existing?.getAttribute('href') || PRODUCT_ICON,
      type: existing?.getAttribute('type') || 'image/png',
    }

    if (logoUrl) {
      const link = existing ?? document.createElement('link')
      link.rel = 'icon'
      link.removeAttribute('type')
      link.href = mediaUrl(logoUrl) || snapshot.href
      if (!existing) document.head.appendChild(link)
    } else {
      existing?.remove()
    }

    return () => {
      const current = document.querySelector<HTMLLinkElement>(selector)
      const link = current ?? document.createElement('link')
      link.rel = 'icon'
      link.type = snapshot.type
      link.href = snapshot.href
      if (!current) document.head.appendChild(link)
    }
  }, [logoUrl])
}
