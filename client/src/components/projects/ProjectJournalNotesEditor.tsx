import { GripVertical, Plus, Trash2 } from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'
import { Button, Field, Input } from '../ui'
import {
  newJournalNote,
  PROJECT_JOURNAL_NOTE_BODY_MAX,
  PROJECT_JOURNAL_NOTE_MAX_COUNT,
} from '../../lib/projectJournalNotes'
import type { ProjectJournalNote } from '../../types/project'

type ProjectJournalNotesEditorProps = {
  value: ProjectJournalNote[]
  onChange: (next: ProjectJournalNote[]) => void
  disabled?: boolean
}

function moveItem<T>(items: T[], from: number, to: number) {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items
  const next = [...items]
  const [row] = next.splice(from, 1)
  next.splice(to, 0, row!)
  return next
}

export function ProjectJournalNotesEditor({
  value,
  onChange,
  disabled = false,
}: ProjectJournalNotesEditorProps) {
  const dragIndex = useRef<number | null>(null)
  const [dragOver, setDragOver] = useState<number | null>(null)

  function updateRow(index: number, patch: Partial<ProjectJournalNote>) {
    onChange(value.map((row, i) => (i === index ? { ...row, ...patch } : row)))
  }

  function removeRow(index: number) {
    onChange(value.filter((_, i) => i !== index))
  }

  function addRow() {
    if (value.length >= PROJECT_JOURNAL_NOTE_MAX_COUNT) return
    onChange([...value, newJournalNote()])
  }

  function onDragStart(index: number, event: DragEvent) {
    if (disabled) return
    dragIndex.current = index
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(index))
  }

  function onDrop(index: number) {
    if (disabled) return
    const from = dragIndex.current
    dragIndex.current = null
    setDragOver(null)
    if (from == null) return
    onChange(moveItem(value, from, index))
  }

  return (
    <Field label="Notes" htmlFor="project-journal-notes-0">
      <div className="space-y-3" id="project-journal-notes-0">
        {value.length === 0 ? (
          <p className="text-sm text-muted">No notes yet. Add a short dated note for this project.</p>
        ) : null}
        {value.map((row, index) => (
          <div
            key={row._id ?? `new-${index}`}
            className={[
              'flex items-start gap-2 rounded-xl border border-line bg-white/[0.02] p-2 dark:border-white/10',
              dragOver === index ? 'ring-1 ring-brand' : '',
            ].join(' ')}
            onDragOver={(event) => {
              if (disabled) return
              event.preventDefault()
              setDragOver(index)
            }}
            onDragLeave={() => setDragOver((current) => (current === index ? null : current))}
            onDrop={() => onDrop(index)}
          >
            <button
              type="button"
              className="mt-2 cursor-grab touch-none text-muted hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
              aria-label="Reorder note"
              disabled={disabled}
              draggable={!disabled}
              onDragStart={(event) => onDragStart(index, event)}
              onDragEnd={() => {
                dragIndex.current = null
                setDragOver(null)
              }}
            >
              <GripVertical className="size-4" />
            </button>
            <textarea
              className="cultivate-field min-h-[3.25rem] flex-1 resize-y py-2 text-sm leading-snug"
              rows={2}
              maxLength={PROJECT_JOURNAL_NOTE_BODY_MAX}
              value={row.body}
              disabled={disabled}
              placeholder="What happened on site, client feedback, next steps…"
              aria-label={`Note ${index + 1}`}
              onChange={(event) => updateRow(index, { body: event.target.value })}
            />
            <div className="flex w-[8.5rem] shrink-0 flex-col gap-1">
              <Input
                type="date"
                size="sm"
                value={row.noteDate}
                disabled={disabled}
                aria-label={`Date for note ${index + 1}`}
                onChange={(event) => updateRow(index, { noteDate: event.target.value })}
              />
            </div>
            <button
              type="button"
              className="mt-1.5 rounded-lg p-1.5 text-muted hover:bg-red-500/10 hover:text-danger disabled:opacity-40"
              aria-label="Remove note"
              disabled={disabled}
              onClick={() => removeRow(index)}
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        ))}
        {disabled ? null : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={value.length >= PROJECT_JOURNAL_NOTE_MAX_COUNT}
            onClick={addRow}
          >
            <Plus className="size-4" />
            Add note
          </Button>
        )}
      </div>
    </Field>
  )
}