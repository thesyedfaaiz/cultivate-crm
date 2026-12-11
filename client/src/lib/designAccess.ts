/** Which home a signed-in person should see. Command Center stays for anyone with the analytical dashboard. */
export function designHomeKind(hasPermission: (key: string) => boolean) {
  if (hasPermission('dashboard.analytical')) return null
  if (hasPermission('drawings.approve')) return 'reviewer' as const
  if (hasPermission('drawings.upload')) return 'designer' as const
  return null
}

/** Designer and Design Manager project pages hide money, stages, and progress. */
export function isDesignOnlyProject(hasPermission: (key: string) => boolean) {
  const draws =
    hasPermission('drawings.upload') || hasPermission('drawings.approve')
  return (
    draws &&
    !hasPermission('stages.manage') &&
    !hasPermission('costs.view') &&
    !hasPermission('dashboard.analytical')
  )
}
