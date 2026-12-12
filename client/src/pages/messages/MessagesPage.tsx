import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, Check, ExternalLink, Mail, MessageSquare, Pencil, ScrollText } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  DataTable,
  Drawer,
  Field,
  IconButton,
  PageHeader,
  PageKpis,
  Stack,
  TableName,
  Tabs,
  Textarea,
  Toggle,
  crumb,
  type DataTableColumn,
} from '../../components/ui'
import { getErrorMessage } from '../../lib/api'
import { createdAtColumn } from '../../lib/createdAtColumn'
import { formatDate, formatDateTime } from '../../lib/formatDate'
import {
  communicationsService,
  type MessageChannelAttempt,
  type MessageLogRecord,
  type MessageTemplateRecord,
} from '../../services/communications'
import { useAuthStore } from '../../store/authStore'

interface WordingDraft {
  body: string
  sms: boolean
  email: boolean
}

function outcomeVariant(outcome?: string) {
  switch (outcome) {
    case 'delivered':
      return 'success' as const
    case 'partial':
      return 'warning' as const
    case 'failed':
      return 'danger' as const
    case 'logged':
      return 'gold' as const
    default:
      return 'muted' as const
  }
}

function outcomeLabel(outcome?: string) {
  switch (outcome) {
    case 'delivered':
      return 'Delivered'
    case 'partial':
      return 'Partial'
    case 'failed':
      return 'Failed'
    case 'logged':
      return 'Log only'
    case 'skipped':
      return 'Skipped'
    default:
      return outcome || 'Unknown'
  }
}

function modeLabel(mode?: string) {
  switch (mode) {
    case 'smtp':
      return 'Real email (SMTP)'
    case 'console':
      return 'Log mode (not delivered)'
    case 'twilio':
      return 'Real SMS (Twilio)'
    case 'skipped':
      return 'Skipped'
    default:
      return mode || '—'
  }
}

function attemptStatusLabel(status?: string) {
  switch (status) {
    case 'sent':
      return 'Sent successfully'
    case 'logged':
      return 'Logged only'
    case 'failed':
      return 'Failed'
    case 'skipped':
      return 'Skipped'
    default:
      return status || '—'
  }
}

function attemptVariant(status?: string) {
  switch (status) {
    case 'sent':
      return 'success' as const
    case 'failed':
      return 'danger' as const
    case 'logged':
      return 'gold' as const
    default:
      return 'muted' as const
  }
}

function formatWhen(value: string) {
  return formatDateTime(value)
}

function skippedLog(row: MessageLogRecord) {
  return row.outcome === 'skipped' || row.delivery === 'skipped'
}

function recipientLabel(row: MessageLogRecord) {
  if (skippedLog(row) && (!row.clientName || row.clientName === 'No recipient')) return 'Nobody to email'
  return row.clientName || '—'
}

function destinationLabel(row: MessageLogRecord) {
  if (row.to && row.to !== 'No recipient') return row.to
  const reason = row.attempts?.find((attempt) => attempt.error)?.error
  if (reason) return reason
  return skippedLog(row) ? 'Nobody to email' : '—'
}

function legacyAttempts(row: MessageLogRecord): MessageChannelAttempt[] {
  const attempts =
    row.attempts && row.attempts.length > 0
      ? row.attempts
      : (row.channels ?? []).map((channel) => ({
          channel,
          to: row.to,
          mode: row.delivery === 'smtp' ? 'smtp' : 'console',
          status: row.delivery === 'smtp' ? 'sent' : 'logged',
        }))
  return attempts.map((attempt) =>
    attempt.to === 'No recipient' ? { ...attempt, to: 'Nobody to email' } : attempt,
  )
}

export function MessagesPage() {
  const navigate = useNavigate()
  const canSend = useAuthStore((state) => state.hasPermission('communications.send'))
  const [tab, setTab] = useState('templates')
  const [audienceTab, setAudienceTab] = useState<'client' | 'staff'>('client')
  const [templates, setTemplates] = useState<MessageTemplateRecord[]>([])
  const [log, setLog] = useState<MessageLogRecord[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState<WordingDraft | null>(null)
  const [selectedLog, setSelectedLog] = useState<MessageLogRecord | null>(null)
  const [loadingLogDetail, setLoadingLogDetail] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      try {
        const [rows, sent] = await Promise.all([
          communicationsService.listTemplates(),
          communicationsService.listLog({ page: 1, pageSize: 50 }),
        ])
        if (cancelled) return
        setTemplates(rows)
        setLog(sent.items)
        setError('')
      } catch (err) {
        if (!cancelled) setError(getErrorMessage(err))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  const editing = templates.find((item) => item._id === editingId) ?? null
  const audienceTemplates = useMemo(
    () =>
      templates.filter((item) =>
        audienceTab === 'staff' ? item.audience === 'staff' : item.audience !== 'staff',
      ),
    [audienceTab, templates],
  )
  const audienceLog = useMemo(
    () =>
      log.filter((item) =>
        audienceTab === 'staff' ? item.audience === 'staff' : item.audience !== 'staff',
      ),
    [audienceTab, log],
  )
  const enabledCount = audienceTemplates.filter((item) => item.enabled).length

  const kpis = useMemo(
    () => [
      {
        id: 'templates',
        label: audienceTab === 'staff' ? 'Staff alerts' : 'Client messages',
        value: audienceTemplates.length,
        icon: <MessageSquare className="size-5" />,
        tone: 'forest' as const,
      },
      {
        id: 'on',
        label: 'Turned on',
        value: enabledCount,
        icon: <Bell className="size-5" />,
        tone: 'gold' as const,
      },
      {
        id: 'log',
        label: 'Sent',
        value: audienceLog.length,
        icon: <ScrollText className="size-5" />,
        tone: 'blue' as const,
      },
    ],
    [audienceLog.length, audienceTab, audienceTemplates.length, enabledCount],
  )

  async function saveTemplate(templateId: string, patch: Partial<WordingDraft> & { enabled?: boolean }) {
    setSaving(true)
    setError('')
    try {
      const saved = await communicationsService.updateTemplate(templateId, patch)
      setTemplates((current) => current.map((row) => (row._id === saved._id ? saved : row)))
      setNote(`Saved ${saved.name}.`)
      return true
    } catch (err) {
      setError(getErrorMessage(err))
      return false
    } finally {
      setSaving(false)
    }
  }

  async function saveWording() {
    if (!editing || !draft) return
    const ok = await saveTemplate(editing._id, draft)
    if (ok) {
      setEditingId(null)
      setDraft(null)
    }
  }

  async function openLog(row: MessageLogRecord) {
    setSelectedLog(row)
    setLoadingLogDetail(true)
    setError('')
    try {
      const detail = await communicationsService.getLog(row._id)
      setSelectedLog(detail)
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setLoadingLogDetail(false)
    }
  }

  const templateColumns: Array<DataTableColumn<MessageTemplateRecord>> = [
    {
      id: 'name',
      header: 'Message',
      cell: (item) => (
        <TableName
          name={item.name}
          description={
            item.audience === 'staff' ? `Staff · ${item.when}` : item.when
          }
        />
      ),
    },
    {
      id: 'channels',
      header: 'Channels',
      cell: (item) => (
        <div className="flex flex-wrap gap-1.5">
          {item.sms ? <Badge variant="forest">SMS</Badge> : null}
          {item.email ? <Badge variant="gold">Email</Badge> : null}
          {!item.sms && !item.email ? <Badge variant="muted">None</Badge> : null}
        </div>
      ),
    },
    {
      id: 'enabled',
      header: 'Send',
      className: 'w-28',
      cell: (item) => (
        <span onClick={(event) => event.stopPropagation()}>
          <Toggle
            size="sm"
            checked={item.enabled}
            disabled={!canSend || saving}
            label={item.enabled ? 'On' : 'Off'}
            onChange={(checked) => void saveTemplate(item._id, { enabled: checked })}
          />
        </span>
      ),
    },
    createdAtColumn<MessageTemplateRecord>(),
    {
      id: 'actions',
      header: '',
      className: 'w-16',
      cell: (item) => (
        <IconButton
          aria-label={`Edit ${item.name}`}
          disabled={!canSend}
          onClick={(event) => {
            event.stopPropagation()
            setEditingId(item._id)
            setDraft({ body: item.body, sms: item.sms, email: item.email })
          }}
        >
          <Pencil className="size-3.5" />
        </IconButton>
      ),
    },
  ]

  const logColumns: Array<DataTableColumn<MessageLogRecord>> = [
    {
      id: 'createdAt',
      header: 'Created at',
      className: 'w-32 whitespace-nowrap',
      cell: (row) => (
        <span className="text-sm text-muted">{formatDate(row.createdAt ?? row.sentAt)}</span>
      ),
    },
    {
      id: 'client',
      header: audienceTab === 'staff' ? 'Recipient' : 'Client',
      cell: (row) => recipientLabel(row),
    },
    {
      id: 'template',
      header: 'Message',
      cell: (row) => (
        <TableName
          name={row.templateName}
          description={
            [
              row.audience === 'staff' ? 'Staff' : null,
              row.projectName,
              row.stageName,
            ]
              .filter(Boolean)
              .join(' · ') || undefined
          }
        />
      ),
    },
    { id: 'to', header: 'To', cell: (row) => destinationLabel(row) },
    {
      id: 'channels',
      header: 'How',
      cell: (row) => (row.channels?.length ? row.channels.join(' + ') : '—'),
    },
    {
      id: 'outcome',
      header: 'Delivery',
      cell: (row) => (
        <Badge variant={outcomeVariant(row.outcome || (row.delivery === 'smtp' ? 'delivered' : 'logged'))}>
          {outcomeLabel(row.outcome || (row.delivery === 'smtp' ? 'delivered' : 'logged'))}
        </Badge>
      ),
    },
  ]

  const detailAttempts = selectedLog ? legacyAttempts(selectedLog) : []

  return (
    <Stack className="gap-5">
      <PageHeader
        breadcrumbs={[crumb.crm, crumb.here('Messages')]}
        icon={<MessageSquare className="size-5" />}
        title="Messages"
        description="Client and staff alerts. Turn Send on per row. Email and SMS are independent toggles. Click a log row for delivery detail."
      />
      {error ? <Alert variant="error">{error}</Alert> : null}
      {note ? (
        <Alert variant="success" onClose={() => setNote('')}>
          {note}
        </Alert>
      ) : null}
      <Tabs
        items={[
          { id: 'client', label: 'Client', count: templates.filter((t) => t.audience !== 'staff').length },
          { id: 'staff', label: 'Staff', count: templates.filter((t) => t.audience === 'staff').length },
        ]}
        value={audienceTab}
        onChange={(next) => setAudienceTab(next === 'staff' ? 'staff' : 'client')}
      />
      <PageKpis items={kpis} />
      <Tabs
        items={[
          {
            id: 'templates',
            label: 'Templates',
            count: audienceTemplates.length,
            icon: <Mail className="size-4" />,
          },
          {
            id: 'log',
            label: 'Log',
            count: audienceLog.length,
            icon: <ScrollText className="size-4" />,
          },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'templates' ? (
        <DataTable
          columns={templateColumns}
          data={audienceTemplates}
          loading={loading}
          getRowId={(item) => item._id}
          emptyIcon={<MessageSquare className="size-5" />}
          emptyMessage="No message types yet."
        />
      ) : null}

      {tab === 'log' ? (
        <DataTable
          columns={logColumns}
          data={audienceLog}
          loading={loading}
          getRowId={(row) => row._id}
          onRowClick={(row) => void openLog(row)}
          emptyIcon={<ScrollText className="size-5" />}
          emptyMessage={
            audienceTab === 'staff'
              ? 'No staff alerts logged yet.'
              : 'No client messages logged yet. Finish a stage or close a project with templates On.'
          }
        />
      ) : null}

      <Drawer
        open={Boolean(editing && draft)}
        onClose={() => {
          setEditingId(null)
          setDraft(null)
        }}
        icon={<Mail className="size-5" />}
        title={editing?.name ?? 'Message'}
        description="Use {clientName}, {project}, {stage}, {date}, and {amount}."
        footer={
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setEditingId(null)
                setDraft(null)
              }}
            >
              Cancel
            </Button>
            <Button type="button" icon={<Check className="size-4" />} disabled={saving} onClick={() => void saveWording()}>
              {saving ? 'Saving…' : 'Save wording'}
            </Button>
          </>
        }
      >
        {editing && draft ? (
          <Stack className="gap-3">
            <Field label="Wording" htmlFor="message-body">
              <Textarea
                leadingIcon={<MessageSquare className="size-4" />}
                id="message-body"
                rows={6}
                value={draft.body}
                onChange={(event) => setDraft({ ...draft, body: event.target.value })}
              />
            </Field>
            <Toggle
              size="sm"
              checked={draft.sms}
              label="SMS"
              onChange={(checked) => setDraft({ ...draft, sms: checked })}
            />
            <Toggle
              size="sm"
              checked={draft.email}
              label="Email"
              onChange={(checked) => setDraft({ ...draft, email: checked })}
            />
          </Stack>
        ) : null}
      </Drawer>

      <Drawer
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        width="lg"
        icon={<ScrollText className="size-5" />}
        title={selectedLog?.templateName ?? 'Message log'}
        description={
          selectedLog
            ? `${formatWhen(selectedLog.sentAt)} · ${selectedLog.clientName}`
            : 'Delivery detail for this client message.'
        }
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setSelectedLog(null)}>
              Close
            </Button>
            {selectedLog?.projectId ? (
              <Button
                type="button"
                variant="secondary"
                icon={<ExternalLink className="size-4" />}
                onClick={() => navigate(`/app/projects/${selectedLog.projectId}`)}
              >
                Open project
              </Button>
            ) : null}
            {selectedLog?.clientId ? (
              <Button
                type="button"
                variant="outline"
                icon={<ExternalLink className="size-4" />}
                onClick={() => navigate(`/app/clients/${selectedLog.clientId}`)}
              >
                Open client
              </Button>
            ) : null}
          </>
        }
      >
        {selectedLog ? (
          <Stack className="gap-4">
            {loadingLogDetail ? <p className="text-sm text-muted">Loading detail…</p> : null}
            <div className="flex flex-wrap gap-2">
              <Badge
                variant={outcomeVariant(
                  selectedLog.outcome || (selectedLog.delivery === 'smtp' ? 'delivered' : 'logged'),
                )}
              >
                {outcomeLabel(
                  selectedLog.outcome || (selectedLog.delivery === 'smtp' ? 'delivered' : 'logged'),
                )}
              </Badge>
              {(selectedLog.channels ?? []).map((channel) => (
                <Badge key={channel} variant="muted">
                  {channel}
                </Badge>
              ))}
            </div>

            <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted">Client</dt>
                <dd className="font-semibold text-ink">{selectedLog.clientName}</dd>
              </div>
              <div>
                <dt className="text-muted">When</dt>
                <dd className="font-semibold text-ink">{formatWhen(selectedLog.sentAt)}</dd>
              </div>
              <div>
                <dt className="text-muted">Project</dt>
                <dd className="font-semibold text-ink">{selectedLog.projectName || '—'}</dd>
              </div>
              <div>
                <dt className="text-muted">Stage</dt>
                <dd className="font-semibold text-ink">{selectedLog.stageName || '—'}</dd>
              </div>
              {selectedLog.amount || selectedLog.paymentStatus || selectedLog.dueDate ? (
                <>
                  <div>
                    <dt className="text-muted">Payment amount</dt>
                    <dd className="font-semibold text-ink">{selectedLog.amount || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Payment status</dt>
                    <dd className="font-semibold text-ink">{selectedLog.paymentStatus || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-muted">Due date</dt>
                    <dd className="font-semibold text-ink">{selectedLog.dueDate || '—'}</dd>
                  </div>
                </>
              ) : null}
              <div className="sm:col-span-2">
                <dt className="text-muted">Subject</dt>
                <dd className="font-semibold text-ink">{selectedLog.subject || '—'}</dd>
              </div>
            </dl>

            <div className="space-y-2">
              <p className="text-sm font-semibold text-ink">Delivery by channel</p>
              {detailAttempts.length === 0 ? (
                <p className="text-sm text-muted">No channel attempts recorded on this entry.</p>
              ) : (
                detailAttempts.map((attempt, index) => (
                  <div
                    key={`${attempt.channel}-${attempt.to}-${index}`}
                    className="rounded-xl border border-line bg-cream-100 px-3 py-3 dark:border-white/10 dark:bg-white/5"
                  >
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink">{attempt.channel}</span>
                      <Badge variant={attemptVariant(attempt.status)}>
                        {attemptStatusLabel(attempt.status)}
                      </Badge>
                      <Badge variant="muted">{modeLabel(attempt.mode)}</Badge>
                    </div>
                    <p className="text-sm text-muted">To: {attempt.to}</p>
                    {attempt.error ? (
                      <p className="mt-1 text-sm text-amber-800 dark:text-amber-200">{attempt.error}</p>
                    ) : null}
                  </div>
                ))
              )}
            </div>

            <div>
              <p className="mb-1.5 text-sm font-semibold text-ink">Message body</p>
              <p className="whitespace-pre-wrap rounded-xl border border-line bg-cream-100 px-3 py-3 text-sm text-ink dark:border-white/10 dark:bg-white/5">
                {selectedLog.body || '—'}
              </p>
            </div>
          </Stack>
        ) : null}
      </Drawer>
    </Stack>
  )
}
