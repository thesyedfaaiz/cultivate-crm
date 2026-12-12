import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { Calendar, Check, ChevronDown, RotateCcw } from 'lucide-react'
import { Avatar, EmptyState, Spinner } from '../../components/ui'
import { cn } from '../../lib/cn'
import { formatDate } from '../../lib/formatDate'
import {
  isStageLate,
  projectUserName,
  userIdOf,
  type ProjectServiceItem,
  type ProjectServiceStage,
  type PunchItem,
  type StageStatus,
} from '../../types/project'

const COLUMNS: Array<{ status: StageStatus; label: string }> = [
  { status: 'not_started', label: 'To do' },
  { status: 'in_progress', label: 'In progress' },
  { status: 'review', label: 'Review' },
  { status: 'done', label: 'Done' },
]

function stageKey(serviceId: string, stageId: string) {
  return `${serviceId}:${stageId}`
}

function assignedIds(stage: ProjectServiceStage) {
  return (stage.assignedUserIds ?? []).map((user) => userIdOf(user)).filter(Boolean)
}

function stageMatchesAssignee(stage: ProjectServiceStage, assigneeId: string) {
  if (!assigneeId) return true
  return assignedIds(stage).includes(assigneeId)
}

function shortName(name: string) {
  const parts = name.split(' ').filter(Boolean)
  if (parts.length < 2) return parts[0] ?? name
  return `${parts[0]} ${parts[1][0]}.`
}

function PersonLine({ users }: { users: ProjectServiceStage['assignedUserIds'] }) {
  const people = (users ?? []).filter((user) => userIdOf(user))
  if (people.length === 0) return <span className="text-xs text-muted">Unassigned</span>
  const name = projectUserName(people[0])
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <Avatar name={name} size="sm" className="size-5 text-[9px]" />
      <span className="truncate text-xs text-ink/80">{shortName(name)}</span>
      {people.length > 1 ? (
        <span className="text-[10px] font-semibold text-muted">+{people.length - 1}</span>
      ) : null}
    </span>
  )
}

export function ProjectStageBoard({
  services,
  punchList,
  canDrag,
  canPunch,
  saving,
  movingStageKey,
  viewToggle,
  onMoveStage,
  onOpenStage,
  onPunchStatus,
}: {
  services: ProjectServiceItem[]
  punchList: PunchItem[]
  canDrag: boolean
  canPunch: boolean
  saving: boolean
  movingStageKey: string
  viewToggle?: ReactNode
  onMoveStage: (serviceId: string, stage: ProjectServiceStage, status: StageStatus) => void
  onOpenStage: (serviceId: string, stage: ProjectServiceStage) => void
  onPunchStatus: (itemId: string, status: PunchItem['status']) => void
}) {
  const [serviceId, setServiceId] = useState('')
  const [assigneeId, setAssigneeId] = useState('')
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [punchCollapsed, setPunchCollapsed] = useState(false)
  const [overKey, setOverKey] = useState('')
  const [dragging, setDragging] = useState<{
    serviceId: string
    stageId: string
    status: StageStatus
  } | null>(null)
  const [pending, setPending] = useState<{
    serviceId: string
    stageId: string
    status: StageStatus
  } | null>(null)
  const [punchPendingId, setPunchPendingId] = useState('')
  const sawMove = useRef(false)
  const sawPunch = useRef(false)
  const dragMoved = useRef(false)

  const people = useMemo(() => {
    const names = new Map<string, string>()
    for (const service of services) {
      for (const stage of service.stages) {
        for (const user of stage.assignedUserIds ?? []) {
          const id = userIdOf(user)
          if (id) names.set(id, projectUserName(user))
        }
      }
    }
    for (const item of punchList) {
      const id = userIdOf(item.assignedToUserId)
      if (id) names.set(id, projectUserName(item.assignedToUserId))
    }
    return [...names.entries()]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [services, punchList])

  const lanes = useMemo(
    () =>
      services
        .filter((service) => !serviceId || service._id === serviceId)
        .map((service) => ({
          service,
          stages: [...service.stages]
            .filter((stage) => stageMatchesAssignee(stage, assigneeId))
            .map((stage) =>
              pending && pending.stageId === stage._id ? { ...stage, status: pending.status } : stage,
            )
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
        })),
    [services, serviceId, assigneeId, pending],
  )

  const counts = useMemo(() => {
    const tally = Object.fromEntries(COLUMNS.map((column) => [column.status, 0])) as Record<
      StageStatus,
      number
    >
    for (const lane of lanes) {
      for (const stage of lane.stages) tally[stage.status] += 1
    }
    return tally
  }, [lanes])

  const punch = punchList.filter((item) => {
    if (!assigneeId) return true
    return userIdOf(item.assignedToUserId) === assigneeId
  })

  useEffect(() => {
    if (!pending) {
      sawMove.current = false
      return
    }
    const service = services.find((item) => item._id === pending.serviceId)
    const stage = service?.stages.find((item) => item._id === pending.stageId)
    if (stage?.status === pending.status) {
      setPending(null)
      return
    }
    if (movingStageKey) sawMove.current = true
    if (sawMove.current && !movingStageKey) setPending(null)
  }, [services, pending, movingStageKey])

  useEffect(() => {
    if (!punchPendingId) {
      sawPunch.current = false
      return
    }
    const item = punchList.find((entry) => entry._id === punchPendingId)
    if (!item) {
      setPunchPendingId('')
      return
    }
    if (saving) sawPunch.current = true
    if (sawPunch.current && !saving) setPunchPendingId('')
  }, [saving, punchList, punchPendingId])

  function dropOn(event: DragEvent, service: ProjectServiceItem, status: StageStatus) {
    event.preventDefault()
    const active = dragging
    setOverKey('')
    setDragging(null)
    if (!canDrag || movingStageKey || pending || !active) return
    if (active.serviceId !== service._id || active.status === status) return
    const stage = service.stages.find((item) => item._id === active.stageId)
    if (!stage || stage.status === status) return
    if (status !== 'done') {
      setPending({ serviceId: service._id, stageId: stage._id, status })
    }
    onMoveStage(service._id, stage, status)
  }

  const boardLocked = Boolean(movingStageKey || pending)

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-end gap-2">
        {viewToggle}
        <select
          aria-label="Filter by service"
          value={serviceId}
          onChange={(event) => setServiceId(event.target.value)}
          className="h-9 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-brand/40 sm:w-auto dark:border-white/15 dark:bg-[#142016]"
        >
          <option value="">All services</option>
          {services.map((service) => (
            <option key={service._id} value={service._id}>
              {service.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by assignee"
          value={assigneeId}
          onChange={(event) => setAssigneeId(event.target.value)}
          className="h-9 w-full rounded-lg border border-line bg-white px-3 text-sm text-ink shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-brand/40 sm:w-auto dark:border-white/15 dark:bg-[#142016]"
        >
          <option value="">All assignees</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
            </option>
          ))}
        </select>
      </div>

      <div className="md:overflow-x-auto md:pb-1">
        <div className="space-y-1 md:min-w-[760px]">
          <div className="hidden gap-3 px-0.5 md:grid md:grid-cols-4">
            {COLUMNS.map((column) => (
              <div
                key={column.status}
                className="flex items-center justify-between rounded-lg bg-[#e7f6e3] px-3 py-2 dark:bg-forest-500/15"
              >
                <span className="text-sm font-semibold text-forest-800 dark:text-forest-100">
                  {column.label}
                </span>
                <span className="inline-flex size-6 items-center justify-center rounded-full bg-white text-xs font-bold tabular-nums text-forest-700 shadow-sm dark:bg-forest-950 dark:text-forest-100">
                  {counts[column.status]}
                </span>
              </div>
            ))}
          </div>

          {lanes.length === 0 ? (
            <EmptyState compact className="px-1 py-6">
              No services match this filter.
            </EmptyState>
          ) : (
            lanes.map(({ service, stages }) => {
              const closed = collapsed[service._id] === true
              const laneDimmed = Boolean(dragging && dragging.serviceId !== service._id)
              return (
                <section key={service._id} className={cn('pt-2', laneDimmed && 'opacity-45')}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-2.5 rounded-lg px-1 py-1.5 text-left"
                    aria-expanded={!closed}
                    onClick={() =>
                      setCollapsed((current) => ({
                        ...current,
                        [service._id]: !current[service._id],
                      }))
                    }
                  >
                    <ChevronDown
                      className={cn('size-4 shrink-0 text-muted transition', closed && '-rotate-90')}
                    />
                    <strong className="truncate text-sm text-ink">{service.name}</strong>
                    <span className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-[#d9ecd6] dark:bg-white/10">
                      <span
                        className="block h-full rounded-full bg-[#3a9b45]"
                        style={{ width: `${Math.max(0, Math.min(100, service.progressPercent || 0))}%` }}
                      />
                    </span>
                    <span className="text-xs font-semibold tabular-nums text-forest-700 dark:text-forest-200">
                      {service.progressPercent || 0}%
                    </span>
                  </button>
                  {closed ? null : (
                    <div className="mt-1 grid grid-cols-1 gap-3 md:grid-cols-4">
                      {COLUMNS.map((column) => {
                        const cards = stages.filter((stage) => stage.status === column.status)
                        const target = stageKey(service._id, column.status)
                        const sameLane = dragging?.serviceId === service._id
                        const canDropHere = Boolean(
                          canDrag && sameLane && dragging && dragging.status !== column.status && !boardLocked,
                        )
                        const hot = overKey === target && canDropHere
                        return (
                          <div
                            key={column.status}
                            role="group"
                            aria-label={`${service.name} ${column.label}`}
                            className={cn(
                              'flex min-h-[5.25rem] flex-col gap-2 rounded-xl border border-dashed p-1.5 transition-colors',
                              hot
                                ? 'border-2 border-[#3c9a45] bg-[#e7f6e3] dark:border-forest-300 dark:bg-forest-500/20'
                                : 'border-[#c5e0c0] bg-[#f4faf3] dark:border-forest-400/35 dark:bg-white/[0.04]',
                            )}
                            onDragOver={(event) => {
                              if (!canDropHere) return
                              event.preventDefault()
                              event.dataTransfer.dropEffect = 'move'
                              setOverKey((current) => (current === target ? current : target))
                            }}
                            onDragLeave={(event) => {
                              if (event.currentTarget.contains(event.relatedTarget as Node)) return
                              setOverKey((current) => (current === target ? '' : current))
                            }}
                            onDrop={(event) => dropOn(event, service, column.status)}
                          >
                            <div className="flex items-center justify-between rounded-lg bg-[#e7f6e3] px-3 py-2 md:hidden dark:bg-forest-500/15">
                              <span className="text-sm font-semibold text-forest-800 dark:text-forest-100">
                                {column.label}
                              </span>
                              <span className="inline-flex size-6 items-center justify-center rounded-full bg-white text-xs font-bold tabular-nums text-forest-700 shadow-sm dark:bg-forest-950 dark:text-forest-100">
                                {cards.length}
                              </span>
                            </div>
                            {cards.map((stage) => {
                              const busy =
                                (pending?.stageId === stage._id && pending.status === stage.status) ||
                                movingStageKey === stageKey(service._id, stage._id)
                              const holding =
                                dragging?.stageId === stage._id && dragging.status === stage.status
                              return (
                                <article
                                  key={stage._id}
                                  role="button"
                                  tabIndex={0}
                                  aria-label={`${stage.name}, ${column.label}`}
                                  aria-busy={busy}
                                  draggable={canDrag && !boardLocked && !busy}
                                  onKeyDown={(event) => {
                                    if (event.key === 'Enter' || event.key === ' ') {
                                      event.preventDefault()
                                      onOpenStage(service._id, stage)
                                    }
                                  }}
                                  onDragStart={(event) => {
                                    dragMoved.current = true
                                    setDragging({
                                      serviceId: service._id,
                                      stageId: stage._id,
                                      status: stage.status,
                                    })
                                    event.dataTransfer.setData(
                                      'text/plain',
                                      JSON.stringify({ serviceId: service._id, stageId: stage._id }),
                                    )
                                    event.dataTransfer.effectAllowed = 'move'
                                  }}
                                  onDragEnd={() => {
                                    setDragging(null)
                                    setOverKey('')
                                    window.setTimeout(() => {
                                      dragMoved.current = false
                                    }, 0)
                                  }}
                                  onClick={() => {
                                    if (dragMoved.current) {
                                      dragMoved.current = false
                                      return
                                    }
                                    if (!busy) onOpenStage(service._id, stage)
                                  }}
                                  className={cn(
                                    'relative overflow-hidden rounded-xl border border-[#e3eee1] border-l-[3px] border-l-[#3a9b45] bg-white px-3 py-2.5 text-left shadow-[0_1px_2px_rgba(20,40,16,0.06)] dark:border-white/10 dark:border-l-[#4caf50] dark:bg-[#162117]',
                                    canDrag && !boardLocked && 'cursor-grab active:cursor-grabbing',
                                    holding && 'opacity-40',
                                    busy && 'pointer-events-none',
                                  )}
                                >
                                  <div className={cn(busy && 'blur-[1.5px]')}>
                                    <div className="flex items-start justify-between gap-2">
                                      <strong className="text-[13px] font-semibold leading-snug text-ink">
                                        {stage.name}
                                      </strong>
                                      <span className="shrink-0 rounded-full bg-[#e5f6e1] px-2 py-0.5 text-xs font-semibold tabular-nums text-[#2f8a3a] dark:bg-forest-500/25 dark:text-forest-200">
                                        {stage.weight}%
                                      </span>
                                    </div>
                                    <div className="mt-2.5 flex items-center justify-between gap-2">
                                      <PersonLine users={stage.assignedUserIds} />
                                      <span className="inline-flex items-center gap-1.5">
                                        <span
                                          className={cn(
                                            'inline-flex items-center gap-1 text-xs text-muted',
                                            isStageLate(stage) && 'text-amber-700 dark:text-amber-300',
                                          )}
                                        >
                                          <Calendar className="size-3.5" />
                                          {formatDate(stage.dueDate)}
                                        </span>
                                        {stage.status === 'done' ? (
                                          <span className="inline-flex size-4 items-center justify-center rounded-full bg-[#3a9b45] text-white">
                                            <Check className="size-2.5" strokeWidth={3} />
                                          </span>
                                        ) : null}
                                      </span>
                                    </div>
                                  </div>
                                  {busy ? (
                                    <div className="absolute inset-0 flex items-center justify-center gap-2 rounded-xl bg-white/55 backdrop-blur-[2px] dark:bg-[#102010]/55">
                                      <Spinner className="size-4" />
                                      <span className="text-xs font-semibold text-forest-800 dark:text-forest-100">
                                        Updating
                                      </span>
                                    </div>
                                  ) : null}
                                </article>
                              )
                            })}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </section>
              )
            })
          )}
        </div>
      </div>

      <section
        className={cn(
          'rounded-2xl border',
          punch.length === 0
            ? 'border-[#d7ead4] bg-[#f4faf3] dark:border-forest-400/20 dark:bg-forest-500/[0.08]'
            : 'border-[#f0e2cf] bg-[#fbf6ef] dark:border-amber-400/20 dark:bg-amber-500/10',
        )}
      >
        <button
          type="button"
          className="flex w-full items-center gap-2 px-3 py-2.5 text-left"
          aria-expanded={!punchCollapsed}
          onClick={() => setPunchCollapsed((current) => !current)}
        >
          <ChevronDown className={cn('size-4 text-muted transition', punchCollapsed && '-rotate-90')} />
          <h3 className="text-sm font-semibold text-ink">Punch list</h3>
        </button>
        {punchCollapsed ? null : (
          <div className="px-3 pb-3">
            {punch.length === 0 ? (
              <div className="flex items-center gap-2.5 rounded-xl border border-dashed border-[#b7d7b3] bg-white/80 px-3 py-2 dark:border-forest-400/30 dark:bg-white/[0.04]">
                <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[#3a9b45] text-white">
                  <Check className="size-3" strokeWidth={3} />
                </span>
                <span className="text-sm font-medium text-forest-800 dark:text-forest-100">
                  Punch list is clear
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {punch.map((item) => {
                  const busy = punchPendingId === item._id && saving
                  const name = projectUserName(item.assignedToUserId)
                  const assigned = Boolean(userIdOf(item.assignedToUserId))
                  return (
                    <article
                      key={item._id}
                      className="relative min-w-56 max-w-xs flex-1 overflow-hidden rounded-xl border border-[#f3e6d4] border-l-[3px] border-l-[#e09a45] bg-white px-3 py-2.5 shadow-[0_1px_2px_rgba(20,40,16,0.05)] dark:border-white/10 dark:border-l-amber-400 dark:bg-[#1c1914]"
                    >
                      <div className={cn(busy && 'blur-[1.5px]')}>
                        <p
                          className={cn(
                            'text-[13px] font-semibold leading-snug text-ink',
                            item.status === 'done' && 'text-muted line-through',
                          )}
                        >
                          {item.description}
                        </p>
                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          {assigned ? (
                            <span className="inline-flex min-w-0 items-center gap-1.5">
                              <Avatar name={name} size="sm" className="size-5 text-[9px]" />
                              <span className="truncate text-xs text-ink/80">{shortName(name)}</span>
                            </span>
                          ) : (
                            <span className="text-xs text-muted">Unassigned</span>
                          )}
                          {canPunch ? (
                            <button
                              type="button"
                              disabled={busy || saving}
                              aria-label={item.status === 'done' ? 'Reopen punch item' : 'Mark punch item done'}
                              onClick={() => {
                                setPunchPendingId(item._id)
                                onPunchStatus(item._id, item.status === 'done' ? 'open' : 'done')
                              }}
                              className={cn(
                                'inline-flex size-5 shrink-0 items-center justify-center rounded-full',
                                item.status === 'done'
                                  ? 'bg-[#3a9b45] text-white'
                                  : 'border border-[#d7c4a8] text-transparent hover:border-[#3a9b45] hover:text-[#3a9b45]',
                              )}
                            >
                              {item.status === 'done' ? (
                                <RotateCcw className="size-3" />
                              ) : (
                                <Check className="size-3" />
                              )}
                            </button>
                          ) : (
                            <span
                              className={cn(
                                'text-[10px] font-semibold uppercase tracking-wide',
                                item.status === 'done' ? 'text-[#2f8a3a]' : 'text-amber-700',
                              )}
                            >
                              {item.status === 'done' ? 'Done' : 'Open'}
                            </span>
                          )}
                        </div>
                      </div>
                      {busy ? (
                        <div className="absolute inset-0 flex items-center justify-center gap-2 rounded-xl bg-white/55 backdrop-blur-[2px] dark:bg-[#1c1914]/55">
                          <Spinner className="size-4" />
                          <span className="text-xs font-semibold text-ink">Updating</span>
                        </div>
                      ) : null}
                    </article>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}
