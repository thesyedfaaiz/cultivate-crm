/**
 * Stage weights (sum 100) roll up to a service. Services roll up to a project
 * with equal weight each. Keep this in step with `client/src/lib/serviceProgress.ts`.
 */

export function stageTemplateError(
  stages: { name: string; weight: number }[] | undefined | null,
): string | null {
  const rows = stages ?? [];
  if (rows.length === 0) return null;
  if (rows.length > 30) return 'A service can have at most 30 stages';
  const names = new Set<string>();
  let sum = 0;
  for (const stage of rows) {
    const name = stage.name.trim();
    if (!name) return 'Each stage needs a name';
    const key = name.toLowerCase();
    if (names.has(key)) return 'Stage names on a service must be unique';
    names.add(key);
    if (!Number.isInteger(stage.weight) || stage.weight < 1 || stage.weight > 100) {
      return 'Each stage weight is a whole number from 1 to 100';
    }
    sum += stage.weight;
  }
  if (sum !== 100) return `Stage weights must add up to 100. They add up to ${sum}.`;
  return null;
}

export function progressFromStages(stages: { weight: number; status: string }[]): number {
  if (stages.length === 0) return 0;
  const total = stages.reduce((sum, stage) => sum + Math.max(0, stage.weight || 0), 0);
  if (total <= 0) return 0;
  const done = stages.reduce(
    (sum, stage) => sum + (stage.status === 'done' ? Math.max(0, stage.weight || 0) : 0),
    0,
  );
  return Math.round((done / total) * 100);
}

/** Each service counts the same; cost does not affect project %. */
export function progressFromServices(services: { progressPercent: number }[]): number {
  if (services.length === 0) return 0;
  const total = services.reduce((sum, service) => sum + (service.progressPercent || 0), 0);
  return Math.round(total / services.length);
}

/** A service with no template gets one stage of its own name at full weight. */
export function snapshotStages(serviceName: string, template?: { name: string; weight: number }[]) {
  const rows = (template ?? [])
    .map((stage) => ({ name: stage.name.trim(), weight: stage.weight }))
    .filter((stage) => stage.name);
  const source = rows.length > 0 ? rows : [{ name: serviceName.trim() || 'Stage', weight: 100 }];
  return source.map((stage, index) => ({
    name: stage.name,
    weight: stage.weight,
    status: 'not_started' as const,
    sortOrder: index,
  }));
}
