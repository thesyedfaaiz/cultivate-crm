import type { ReactNode } from 'react'
import { PageHeader } from './ui'
import { useAuthStore } from '../store/authStore'

export function RequireAccess({
  permission,
  anyOf,
  title,
  children,
}: {
  permission?: string
  anyOf?: string[]
  title: string
  children: ReactNode
}) {
  const hasPermission = useAuthStore((state) => state.hasPermission)
  const allowed = permission
    ? hasPermission(permission)
    : (anyOf ?? []).some((key) => hasPermission(key))
  if (!allowed) {
    return (
      <PageHeader title={title} description="You do not have permission to view this page." />
    )
  }
  return children
}
