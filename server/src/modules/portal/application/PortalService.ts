import { Types } from 'mongoose';
import { AppError } from '../../../shared/errors/AppError.js';
import type { TenantContext } from '../../access/application/PermissionResolver.js';
import { PermissionResolver } from '../../access/application/PermissionResolver.js';
import { ClientModel } from '../../clients/infrastructure/ClientModel.js';
import { ClientDocumentModel } from '../../clients/infrastructure/ClientDocumentModel.js';
import { ProjectModel } from '../../projects/infrastructure/ProjectModel.js';
import { ContractModel } from '../../contracts/infrastructure/ContractModel.js';
import { PaymentModel } from '../../payments/infrastructure/PaymentModel.js';
import { OrganizationModel } from '../../organization/infrastructure/OrganizationModel.js';
import { nextPortalMilestone, portalTimeline, type PortalProject } from '../domain/portalTimeline.js';

function id(value: unknown) { return String(value ?? ''); }
function validId(value: string) { if (!Types.ObjectId.isValid(value)) throw AppError.notFound('Record not found'); return value; }
function cents(value: number) { return Math.round(Number(value) * 100); }
function fromCents(value: number) { return value / 100; }

export class PortalService {
  constructor(private readonly permissions: PermissionResolver) {}

  private async actor(actor: TenantContext) {
    const clientId = this.permissions.requirePortalActor(actor);
    const client = await ClientModel.findOne({ _id: clientId, organizationId: actor.organizationId, deletedAt: null }).select('name').lean();
    if (!client) throw AppError.forbidden('Client account is unavailable');
    return { clientId, client };
  }

  private async project(actor: TenantContext, projectId: string) {
    await this.actor(actor);
    const project = await ProjectModel.findOne({ _id: validId(projectId), organizationId: actor.organizationId, deletedAt: null }).lean();
    if (!project) throw AppError.notFound('Project not found');
    this.permissions.assertClientOwnsResource(actor, id(project.clientId));
    return project;
  }

  private projectCard(project: PortalProject) {
    const nextMilestone = nextPortalMilestone(project);
    const currentStage = portalTimeline(project).flatMap((service) => service.stages).find((stage) => stage.status === 'in_progress' || stage.status === 'review');
    return { id: id(project._id), title: project.title, number: project.projectNumber, status: project.status, workType: project.workType, progressPercent: project.progressPercent ?? 0, scheduleStatus: project.scheduleStatus ?? 'on_track', scheduleSlipDays: project.scheduleSlipDays ?? 0, targetCompletionDate: project.targetCompletionDate ?? null, currentPhase: currentStage?.name ?? nextMilestone?.name ?? (project.status === 'done' ? 'Completed' : 'Not started'), nextMilestone };
  }

  async projects(actor: TenantContext) {
    const { clientId } = await this.actor(actor);
    const rows = await ProjectModel.find({ organizationId: actor.organizationId, clientId, deletedAt: null }).select('title projectNumber contractId status workType progressPercent scheduleStatus scheduleSlipDays targetCompletionDate services.name services.sortOrder services.stages.name services.stages.status services.stages.dueDate services.stages.sortOrder recurringBilling.enabled').sort({ status: 1, createdAt: -1 }).lean();
    const contracts = await ContractModel.find({ organizationId: actor.organizationId, clientId, deletedAt: null, _id: { $in: rows.map((row) => row.contractId).filter(Boolean) } }).select('contractNumber currentValue').lean();
    const byId = new Map(contracts.map((contract) => [id(contract._id), contract]));
    return rows.map((row) => { const contract = byId.get(id(row.contractId)); return { ...this.projectCard(row as PortalProject), contractNumber: contract?.contractNumber ?? null, contractValue: contract?.currentValue ?? null }; });
  }

  async home(actor: TenantContext) {
    const { client } = await this.actor(actor);
    const [projects, payments, org, projectRows] = await Promise.all([this.projects(actor), this.payments(actor), OrganizationModel.findById(actor.organizationId).select('name logoUrl').lean(), ProjectModel.find({ organizationId: actor.organizationId, clientId: this.permissions.requirePortalActor(actor), deletedAt: null }).select('title status recurringBilling.enabled services.name services.sortOrder services.stages.name services.stages.status services.stages.dueDate services.stages.sortOrder services.stages.photos.fileId services.stages.photos.name services.stages.photos.createdAt').lean()]);
    const upcomingMilestones = projectRows.filter((project) => project.status !== 'done' && !project.recurringBilling?.enabled).flatMap((project) => (project.services ?? []).flatMap((service) => (service.stages ?? []).filter((stage) => stage.status !== 'done' && stage.dueDate).map((stage) => ({ id: id(stage._id), projectId: id(project._id), projectTitle: project.title, name: stage.name, dueDate: stage.dueDate })))).sort((a, b) => new Date(a.dueDate!).getTime() - new Date(b.dueDate!).getTime()).slice(0, 4);
    const latestUpdates = projectRows.flatMap((project) => (project.services ?? []).flatMap((service) => (service.stages ?? []).flatMap((stage) => (stage.photos ?? []).map((photo) => ({ fileId: id(photo.fileId), projectId: id(project._id), projectTitle: project.title, stageName: stage.name, name: photo.name, uploadedAt: photo.createdAt }))))).sort((a, b) => new Date(b.uploadedAt ?? 0).getTime() - new Date(a.uploadedAt ?? 0).getTime()).slice(0, 3);
    return { greeting: client.name, organization: { name: org?.name ?? '', logoUrl: org?.logoUrl ?? null }, projects, payments, upcomingMilestones, latestUpdates };
  }

  async projectDetail(actor: TenantContext, projectId: string) {
    const project = await this.project(actor, projectId);
    const contract = await ContractModel.findOne({ _id: project.contractId, organizationId: actor.organizationId, clientId: project.clientId, deletedAt: null }).select('contractNumber currentValue').lean();
    const photos = (project.services ?? []).flatMap((service) => (service.stages ?? []).flatMap((stage) => (stage.photos ?? []).map((photo) => ({ fileId: id(photo.fileId), name: photo.name, stageName: stage.name, serviceName: service.name, uploadedAt: photo.createdAt }))));
    return { ...this.projectCard(project), contractNumber: contract?.contractNumber ?? null, contractValue: contract?.currentValue ?? null, startDate: project.startDate ?? null, completedAt: project.completedAt ?? null, recurring: Boolean(project.recurringBilling?.enabled), warranty: project.status === 'done' ? project.warranty ?? null : null, contract: contract ? { id: id(project.contractId), number: contract.contractNumber, value: contract.currentValue } : null, photos };
  }

  async timeline(actor: TenantContext, projectId: string) { return portalTimeline(await this.project(actor, projectId)); }

  async contract(actor: TenantContext, contractId: string) {
    await this.actor(actor);
    const contract = await ContractModel.findOne({ _id: validId(contractId), organizationId: actor.organizationId, deletedAt: null }).lean();
    if (!contract) throw AppError.notFound('Contract not found');
    this.permissions.assertClientOwnsResource(actor, id(contract.clientId));
    return { id: id(contract._id), number: contract.contractNumber, title: contract.title, status: contract.status, originalValue: contract.originalValue, currentValue: contract.currentValue, startDate: contract.startDate ?? null, endDate: contract.endDate ?? null, externalFileUrl: /^https?:\/\//i.test(contract.contractFileUrl ?? '') ? contract.contractFileUrl : null, approvedChangeOrders: (contract.changeOrders ?? []).filter((order) => order.status === 'approved').map((order) => ({ id: id(order._id), description: order.description, value: order.value, approvedAt: order.approvedAt ?? null })), files: (contract.files ?? []).map((file) => ({ fileId: id(file.fileId), name: file.name })) };
  }

  async documents(actor: TenantContext, page = 1, limit = 20, projectId?: string) {
    const { clientId } = await this.actor(actor);
    let contractId: string | undefined;
    if (projectId) contractId = id((await this.project(actor, projectId)).contractId);
    const filter: Record<string, unknown> = { organizationId: actor.organizationId, clientId, deletedAt: null };
    if (projectId) filter.$or = [{ projectId }, { contractId }, { projectId: null, contractId: null }];
    const [rows, total, contracts] = await Promise.all([
      ClientDocumentModel.find(filter).select('name category url fileId projectId contractId createdAt').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      ClientDocumentModel.countDocuments(filter),
      page === 1 ? ContractModel.find({ organizationId: actor.organizationId, clientId, deletedAt: null, ...(contractId ? { _id: contractId } : {}) }).select('contractNumber files').lean() : Promise.resolve([]),
    ]);
    return { items: rows.map((row) => ({ id: id(row._id), name: row.name, category: row.category, url: row.url ?? null, fileId: row.fileId ? id(row.fileId) : null, projectId: row.projectId ? id(row.projectId) : null, contractId: row.contractId ? id(row.contractId) : null, createdAt: row.createdAt })), total, page, limit, contractFiles: contracts.flatMap((contract) => (contract.files ?? []).map((file) => ({ fileId: id(file.fileId), name: file.name, contractId: id(contract._id), contractNumber: contract.contractNumber }))) };
  }

  async payments(actor: TenantContext) {
    const { clientId } = await this.actor(actor);
    const [contracts, receipts, projects, paymentRows] = await Promise.all([
      ContractModel.find({ organizationId: actor.organizationId, clientId, deletedAt: null }).select('contractNumber currentValue').lean(),
      PaymentModel.aggregate<{ _id: Types.ObjectId; received: number }>([{ $match: { organizationId: new Types.ObjectId(actor.organizationId), clientId: new Types.ObjectId(clientId), deletedAt: null, direction: { $ne: 'partner' } } }, { $group: { _id: '$contractId', received: { $sum: '$amount' } } }]),
      ProjectModel.find({ organizationId: actor.organizationId, clientId, deletedAt: null }).select('_id contractId title').lean(),
      PaymentModel.find({ organizationId: actor.organizationId, clientId, deletedAt: null, direction: { $ne: 'partner' } }).select('contractId amount paidAt method').sort({ paidAt: -1 }).lean(),
    ]);
    const byContract = new Map(receipts.map((row) => [id(row._id), row.received]));
    const byProject = new Map(projects.map((row) => [id(row.contractId), { id: id(row._id), title: row.title }]));
    const items = contracts.map((contract) => { const receivedCents = cents(byContract.get(id(contract._id)) ?? 0); const valueCents = cents(contract.currentValue); return { contractId: id(contract._id), contractNumber: contract.contractNumber, project: byProject.get(id(contract._id)) ?? null, contractValue: fromCents(valueCents), received: fromCents(receivedCents), outstanding: fromCents(Math.max(0, valueCents - receivedCents)), receipts: paymentRows.filter((row) => id(row.contractId) === id(contract._id)).map((row) => ({ id: id(row._id), amount: row.amount, paidAt: row.paidAt, method: row.method ?? null })) }; });
    return { items, totals: { contractValue: fromCents(items.reduce((sum, item) => sum + cents(item.contractValue), 0)), received: fromCents(items.reduce((sum, item) => sum + cents(item.received), 0)), outstanding: fromCents(items.reduce((sum, item) => sum + cents(item.outstanding), 0)) } };
  }
}
