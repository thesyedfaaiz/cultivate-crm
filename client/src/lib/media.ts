/**
 * Turns a stored upload path into a URL the browser can load.
 * Absolute and data URLs are already usable. A relative `/uploads/...` path
 * stays on this origin in development (the dev server proxies it) and is
 * rooted on the API origin when the API lives on another host.
 */
export function mediaUrl(path?: string | null) {
  if (!path) return undefined
  if (
    path.startsWith('data:') ||
    path.startsWith('blob:') ||
    path.startsWith('http://') ||
    path.startsWith('https://')
  ) {
    return path
  }
  const api = import.meta.env.VITE_API_URL || '/api'
  if (api.startsWith('http')) {
    return new URL(path, new URL(api).origin).toString()
  }
  return path
}
