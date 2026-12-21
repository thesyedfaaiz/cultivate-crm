import { Types } from 'mongoose';
import { ProjectModel } from '../modules/projects/infrastructure/ProjectModel.js';

export type MigrateProjectJournalNotesStats = {
  scanned: number;
  migratedLegacy: number;
  alreadyMigrated: number;
  clearedLegacy: number;
};

/**
 * Moves legacy project.notes text into journalNotes[0] when journalNotes is empty.
 */
export async function migrateProjectJournalNotes(): Promise<MigrateProjectJournalNotesStats> {
  const stats: MigrateProjectJournalNotesStats = {
    scanned: 0,
    migratedLegacy: 0,
    alreadyMigrated: 0,
    clearedLegacy: 0,
  };

  const projects = await ProjectModel.find({ deletedAt: null })
    .select('_id notes journalNotes updatedAt startDate createdAt')
    .lean();

  for (const project of projects) {
    stats.scanned += 1;
    const legacy = typeof project.notes === 'string' ? project.notes.trim() : '';
    const journal = project.journalNotes ?? [];

    if (journal.length > 0) {
      stats.alreadyMigrated += 1;
      if (legacy) {
        await ProjectModel.updateOne({ _id: project._id }, { $unset: { notes: '' } });
        stats.clearedLegacy += 1;
      }
      continue;
    }

    if (!legacy) {
      stats.alreadyMigrated += 1;
      continue;
    }

    const fallback =
      (project.updatedAt && new Date(project.updatedAt)) ||
      (project.startDate && new Date(project.startDate as Date)) ||
      (project.createdAt && new Date(project.createdAt as Date)) ||
      new Date();

    await ProjectModel.updateOne(
      { _id: project._id },
      {
        $set: {
          journalNotes: [
            {
              _id: new Types.ObjectId(),
              body: legacy.slice(0, 500),
              noteDate: fallback,
              sortOrder: 0,
            },
          ],
        },
        $unset: { notes: '' },
      },
    );
    stats.migratedLegacy += 1;
    stats.clearedLegacy += 1;
  }

  return stats;
}