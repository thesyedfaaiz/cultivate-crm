import { Types } from 'mongoose';
import { AppError } from '../../../shared/errors/AppError.js';
import { ServiceModel } from '../../catalog/infrastructure/ServiceModel.js';
import { DrawingModel } from '../../drawings/infrastructure/DrawingModel.js';

export const DESIGN_LINE_REQUIRED =
  'Add a design service, or turn on Design already available.';
export const DESIGN_FILE_REQUIRED =
  'Add at least one design on this contract before starting the project.';

type DesignLine = {
  serviceId?: { toString(): string } | string | null;
  name: string;
};

function serviceKey(serviceId: DesignLine['serviceId']) {
  if (!serviceId) return '';
  const value = String(serviceId);
  return Types.ObjectId.isValid(value) ? value : '';
}

export async function partitionDesignLines<T extends DesignLine>(organizationId: string, lines: T[]) {
  const ids = lines.map((line) => serviceKey(line.serviceId)).filter(Boolean);
  const services = ids.length
    ? await ServiceModel.find({
        organizationId,
        _id: { $in: ids },
        isDesign: true,
        deletedAt: null,
      })
        .select('_id')
        .lean()
    : [];
  const designIds = new Set(services.map((service) => String(service._id)));
  const design: T[] = [];
  const rest: T[] = [];
  for (const line of lines) {
    const id = serviceKey(line.serviceId);
    if (id && designIds.has(id)) design.push(line);
    else rest.push(line);
  }
  return { design, rest };
}

export async function assertDesignServicePresent(organizationId: string, lines: DesignLine[]) {
  const { design } = await partitionDesignLines(organizationId, lines);
  if (!design.length) throw AppError.badRequest(DESIGN_LINE_REQUIRED);
}

export async function assertDesignOnContract(
  organizationId: string,
  clientId: Types.ObjectId | string,
  contractId: Types.ObjectId | string,
) {
  const design = await DrawingModel.findOne({
    organizationId,
    clientId,
    contractId,
    deletedAt: null,
  }).lean();
  if (!design) throw AppError.badRequest(DESIGN_FILE_REQUIRED);
}
