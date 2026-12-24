import type { ProjectDocument } from '../../projects/infrastructure/ProjectModel.js';

export type PortalProject = Pick<ProjectDocument, '_id' | 'title' | 'projectNumber' | 'status' | 'workType' | 'progressPercent' | 'scheduleStatus' | 'scheduleSlipDays' | 'targetCompletionDate' | 'startDate' | 'completedAt' | 'contractId' | 'services' | 'recurringBilling' | 'warranty'>;

export function portalTimeline(project: PortalProject) {
  if (project.recurringBilling?.enabled) return [];
  return (project.services ?? []).slice().sort((a, b) => a.sortOrder - b.sortOrder).map((service) => ({
    id: String(service._id), name: service.name, progressPercent: service.progressPercent ?? 0,
    stages: (service.stages ?? []).slice().sort((a, b) => a.sortOrder - b.sortOrder).map((stage) => ({ id: String(stage._id), name: stage.name, status: stage.status, dueDate: stage.dueDate ?? null, completedAt: stage.completedAt ?? null })),
  }));
}

export function nextPortalMilestone(project: PortalProject) {
  if (project.recurringBilling?.enabled) return { name: 'Recurring service', serviceName: '', dueDate: project.targetCompletionDate ?? null };
  for (const service of portalTimeline(project)) {
    const stage = service.stages.find((item) => item.status !== 'done');
    if (stage) return { name: stage.name, serviceName: service.name, dueDate: stage.dueDate };
  }
  return null;
}
