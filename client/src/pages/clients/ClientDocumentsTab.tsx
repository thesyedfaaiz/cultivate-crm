import { useRef, useState, type FormEvent } from 'react'
import { Check, ExternalLink, FileText, Link2, Pencil, Plus, ScrollText, Trash2, Upload } from 'lucide-react'
import {
  Alert,
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  Drawer,
  Field,
  IconButton,
  Input,
  Select,
  Stack,
  TableName,
  Textarea,
  type DataTableColumn,
} from '../../components/ui'
import type { usePagedList } from '../../hooks/usePagedList'
import { StoredFileLink } from '../../components/files/StoredFile'
import { getErrorMessage } from '../../lib/api'
import { createdAtColumn } from '../../lib/createdAtColumn'
import { clientsService } from '../../services'
import {
  DOCUMENT_CATEGORY_OPTIONS,
  DOCUMENT_SEGMENT_CHOICES,
  type ClientDocumentRecord,
  type DocumentCategory,
} from '../../types/document'

const emptyForm = (category: DocumentCategory) => ({ name: '', url: '', note: '', category })

export function ClientDocumentsTab({
  clientId,
  canUpdate,
  documents,
  contractId,
  projectId,
  defaultCategory = 'general',
  emptyMessage = 'No documents linked here yet.',
  onChanged,
}: {
  clientId: string
  canUpdate: boolean
  documents: ReturnType<typeof usePagedList<ClientDocumentRecord>>
  contractId?: string
  projectId?: string
  defaultCategory?: DocumentCategory
  emptyMessage?: string
  onChanged?: () => void
}) {
  const [open, setOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [form, setForm] = useState(() => emptyForm(defaultCategory))
  const [file, setFile] = useState<File | null>(null)
  const [editingFile, setEditingFile] = useState(false)
  const [removeTarget, setRemoveTarget] = useState<ClientDocumentRecord | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  function resetFileInput() {
    if (fileInput.current) fileInput.current.value = ''
  }

  function openCreate() {
    setEditingId(null)
    const category = defaultCategory === 'contract' ? 'general' : defaultCategory
    setForm(emptyForm(category))
    setFile(null)
    setEditingFile(false)
    resetFileInput()
    setFormError('')
    setOpen(true)
  }

  function openEdit(document: ClientDocumentRecord) {
    setEditingId(document._id)
    setFile(null)
    setEditingFile(Boolean(document.fileId))
    resetFileInput()
    setForm({
      name: document.name,
      url: document.url ?? '',
      note: document.note ?? '',
      category: document.category ?? 'general',
    })
    setFormError('')
    setOpen(true)
  }

  const editing = documents.items.find((item) => item._id === editingId)
  const contractSegmentLocked = editing?.category === 'contract'

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const name = form.name.trim()
    const url = form.url.trim()
    if (!name) {
      setFormError('Name is required')
      return
    }
    if ((!editingId && form.category === 'contract') || (file && contractSegmentLocked)) {
      setFormError('Contract files are uploaded from the contract form.')
      return
    }
    const note = form.note.trim() || undefined
    const attachment = {
      category: contractSegmentLocked ? ('contract' as const) : form.category,
      contractId: contractId || editing?.contractId,
      projectId: projectId || editing?.projectId,
    }
    if (file) {
      setSaving(true)
      setFormError('')
      try {
        const uploaded = { name, note, ...attachment }
        if (editingId) {
          await clientsService.replaceDocumentFile(clientId, editingId, file, uploaded)
        } else {
          await clientsService.uploadDocument(clientId, file, uploaded)
        }
        setOpen(false)
        documents.reload()
        onChanged?.()
      } catch (err) {
        setFormError(getErrorMessage(err))
      } finally {
        setSaving(false)
      }
      return
    }
    if (!editingFile && !/^https?:\/\//i.test(url)) {
      setFormError('Add a file, or a link that starts with http:// or https://')
      return
    }
    const payload = { name, url, note, ...attachment }
    setSaving(true)
    setFormError('')
    try {
      if (editingId) {
        await clientsService.updateDocument(clientId, editingId, payload)
      } else {
        await clientsService.createDocument(clientId, payload)
      }
      setOpen(false)
      documents.reload()
      onChanged?.()
    } catch (err) {
      setFormError(getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  async function remove(documentId: string) {
    setSaving(true)
    try {
      await clientsService.deleteDocument(clientId, documentId)
      documents.reload()
      onChanged?.()
    } catch (err) {
      setFormError(getErrorMessage(err))
    } finally {
      setRemoveTarget(null)
      setSaving(false)
    }
  }

  const columns: Array<DataTableColumn<ClientDocumentRecord>> = [
    {
      id: 'name',
      header: 'Name',
      cell: (document) => <TableName name={document.name} description={document.note} />,
    },
    {
      id: 'category',
      header: 'Segment',
      className: 'w-28',
      cell: (document) => (
        <Badge variant={document.category === 'design' ? 'gold' : 'muted'}>
          {DOCUMENT_CATEGORY_OPTIONS.find((item) => item.value === (document.category ?? 'general'))?.label}
        </Badge>
      ),
    },
    createdAtColumn<ClientDocumentRecord>(),
    {
      id: 'link',
      header: 'Link',
      cell: (document) =>
        document.fileId ? (
          <span onClick={(event) => event.stopPropagation()}>
            <StoredFileLink fileId={document.fileId} name="Open file" />
          </span>
        ) : document.url ? (
          <a
            href={document.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-forest-700 underline-offset-2 hover:underline dark:text-forest-300"
            onClick={(event) => event.stopPropagation()}
          >
            Open
            <ExternalLink className="size-3.5" />
          </a>
        ) : null,
    },
    {
      id: 'actions',
      header: '',
      className: 'w-24',
      cell: (document) =>
        canUpdate ? (
          <div className="flex justify-end gap-1">
            <IconButton
              aria-label="Edit document"
              onClick={(event) => {
                event.stopPropagation()
                openEdit(document)
              }}
            >
              <Pencil className="size-3.5" />
            </IconButton>
            <IconButton
              aria-label="Remove document"
              tone="danger"
              onClick={(event) => {
                event.stopPropagation()
                setFormError('')
                setRemoveTarget(document)
              }}
            >
              <Trash2 className="size-3.5" />
            </IconButton>
          </div>
        ) : null,
    },
  ]

  return (
    <Stack className="gap-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-forest-700 dark:text-forest-300">
          <ScrollText className="size-5" />
          <h3 className="text-base font-bold text-ink">Documents</h3>
        </div>
        {canUpdate ? (
          <Button type="button" size="sm" onClick={openCreate} icon={<Plus className="size-4" />}>
            Add document
          </Button>
        ) : null}
      </div>
      {documents.error ? <Alert variant="error">{documents.error}</Alert> : null}
      {formError && !open ? <Alert variant="error">{formError}</Alert> : null}
      <DataTable
        columns={columns}
        data={documents.items}
        getRowId={(document) => document._id}
        loading={documents.initialLoading}
        pagination={documents.pagination}
        emptyIcon={<ScrollText className="size-5" />}
        emptyMessage={emptyMessage}
      />
      <Drawer
        open={open}
        onClose={() => !saving && setOpen(false)}
        icon={<Link2 className="size-5" />}
        title={editingId ? 'Edit document' : 'Add document'}
        description="Upload a file, or keep a link to one that already lives somewhere else."
        footer={
          <>
            <Button type="button" variant="ghost" disabled={saving} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="client-document-form" disabled={saving} icon={<Check className="size-4" />}>
              {saving ? 'Saving…' : 'Save document'}
            </Button>
          </>
        }
      >
        <form id="client-document-form" className="space-y-3" onSubmit={onSubmit}>
          {formError ? <Alert variant="error">{formError}</Alert> : null}
          <Field label="Name" htmlFor="document-name" requiredMark>
            <Input
              leadingIcon={<FileText className="size-4" />}
              id="document-name"
              required
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="Survey, drawing, permit"
            />
          </Field>
          {contractSegmentLocked ? (
            <Field label="Segment" htmlFor="document-category">
              <Input id="document-category" value="Contract" disabled />
              <p className="mt-1 text-xs text-muted">
                Contract files are managed from the contract form. You can rename or remove this copy here.
              </p>
            </Field>
          ) : (
            <Field label="Segment" htmlFor="document-category">
              <Select
                id="document-category"
                value={form.category === 'contract' ? 'general' : form.category}
                onChange={(event) =>
                  setForm((current) => ({ ...current, category: event.target.value as DocumentCategory }))
                }
              >
                {DOCUMENT_SEGMENT_CHOICES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {contractSegmentLocked ? (
            <p className="text-sm text-muted">Replace the file from Contract details → Contract files.</p>
          ) : editingFile ? (
            <p className="text-sm text-muted">This document is a stored file. The name, segment, and note can change.</p>
          ) : (
            <>
              <Field
                label="File"
                htmlFor="document-file"
                hint="PNG, JPEG, WebP, or PDF. Up to 12 MB."
              >
                <input
                  ref={fileInput}
                  id="document-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  className="hidden"
                  onChange={(event) => {
                    const picked = event.target.files?.[0] ?? null
                    setFile(picked)
                    if (picked && !form.name.trim()) {
                      setForm((current) => ({ ...current, name: picked.name }))
                    }
                  }}
                />
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    icon={<Upload className="size-4" />}
                    onClick={() => fileInput.current?.click()}
                  >
                    {file ? file.name : editingId ? 'Upload a file instead' : 'Choose a file'}
                  </Button>
                  {file && editingId ? (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        setFile(null)
                        resetFileInput()
                      }}
                    >
                      Keep the link
                    </Button>
                  ) : null}
                </div>
              </Field>
              <Field
                label="Link"
                htmlFor="document-url"
                hint={
                  file
                    ? 'This file replaces the link when you save.'
                    : editingId
                      ? 'Keep this link, or upload a file to store it here instead.'
                      : 'Required when no file is selected.'
                }
              >
                <Input
                  leadingIcon={<Link2 className="size-4" />}
                  id="document-url"
                  type="url"
                  value={form.url}
                  disabled={Boolean(file)}
                  onChange={(event) => setForm((current) => ({ ...current, url: event.target.value }))}
                  placeholder="https://"
                />
              </Field>
            </>
          )}
          <Field label="Note" htmlFor="document-note">
            <Textarea
              leadingIcon={<ScrollText className="size-4" />}
              id="document-note"
              value={form.note}
              onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))}
            />
          </Field>
        </form>
      </Drawer>

      <ConfirmDialog
        open={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => removeTarget && void remove(removeTarget._id)}
        icon={<Trash2 className="size-5" />}
        title="Remove document?"
        description={removeTarget ? `"${removeTarget.name}" will no longer be listed here.` : undefined}
        confirmLabel="Remove document"
        busyLabel="Removing…"
        busy={saving}
      >
        <p className="text-sm text-muted">
          Uploaded files are removed with the document. Links can be added again later.
        </p>
      </ConfirmDialog>
    </Stack>
  )
}
