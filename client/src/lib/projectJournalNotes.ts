import type { ProjectJournalNote, ProjectRecord } from '../types/project'

export const PROJECT_JOURNAL_NOTE_BODY_MAX = 500
export const PROJECT_JOURNAL_NOTE_MAX_COUNT = 50

export function todayIsoDate() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function journalNotesFromProject(project: ProjectRecord): ProjectJournalNote[] {
  const rows = project.journalNotes ?? []
  if (rows.length > 0) {
    return [...rows]
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      .map((row) => ({
        _id: row._id,
        body: row.body,
        noteDate: row.noteDate.slice(0, 10),
        sortOrder: row.sortOrder,
      }))
  }
  const legacy = project.notes?.trim()
  if (legacy) {
    return [{ body: legacy.slice(0, PROJECT_JOURNAL_NOTE_BODY_MAX), noteDate: todayIsoDate() }]
  }
  return []
}

export function journalNotesForSave(rows: ProjectJournalNote[]): ProjectJournalNote[] {
  return rows
    .map((row) => ({
      ...(row._id ? { _id: row._id } : {}),
      body: row.body.trim(),
      noteDate: row.noteDate,
    }))
    .filter((row) => row.body.length > 0 && row.noteDate)
}

export function newJournalNote(): ProjectJournalNote {
  return { body: '', noteDate: todayIsoDate() }
}