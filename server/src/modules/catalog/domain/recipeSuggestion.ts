export const MAX_QTY_PER_UNIT = 100_000;
export const MAX_WASTAGE_PERCENT = 100;

export interface RecipeQuantitySuggestion {
  materialId: string;
  qtyPerUnit: number;
  wastagePercent: number;
}

export type AcceptedRecipeQuantities =
  | { ok: true; quantities: RecipeQuantitySuggestion[] }
  | { ok: false; reason: string };

/**
 * The model may only return a quantity and a wastage percent for each selected material.
 * A mismatch is a failure. Callers do not apply a partial list.
 */
export function acceptRecipeQuantities(
  requestedMaterialIds: readonly string[],
  quantities: readonly { materialId: string; qtyPerUnit: number; wastagePercent: number }[],
): AcceptedRecipeQuantities {
  if (requestedMaterialIds.length === 0) {
    return { ok: false, reason: 'Select at least one material.' };
  }
  const requested = new Set(requestedMaterialIds);
  if (requested.size !== requestedMaterialIds.length) {
    return { ok: false, reason: 'Each material can only be selected once.' };
  }

  const byId = new Map<string, { qtyPerUnit: number; wastagePercent: number }>();
  for (const row of quantities) {
    if (!requested.has(row.materialId)) {
      return { ok: false, reason: 'The suggestion included a material that was not selected.' };
    }
    if (byId.has(row.materialId)) {
      return { ok: false, reason: 'The suggestion repeated a material.' };
    }
    if (!Number.isFinite(row.qtyPerUnit) || row.qtyPerUnit < 0 || row.qtyPerUnit > MAX_QTY_PER_UNIT) {
      return { ok: false, reason: 'A suggested quantity is not a usable number.' };
    }
    if (
      !Number.isFinite(row.wastagePercent) ||
      row.wastagePercent < 0 ||
      row.wastagePercent > MAX_WASTAGE_PERCENT
    ) {
      return { ok: false, reason: 'A suggested wastage percent is not between 0 and 100.' };
    }
    byId.set(row.materialId, {
      qtyPerUnit: Number(row.qtyPerUnit.toFixed(6)),
      wastagePercent: Number(row.wastagePercent.toFixed(2)),
    });
  }

  if (byId.size !== requested.size) {
    return { ok: false, reason: 'The suggestion did not include every selected material.' };
  }

  const ordered: RecipeQuantitySuggestion[] = [];
  for (const materialId of requestedMaterialIds) {
    const row = byId.get(materialId);
    if (!row) {
      return { ok: false, reason: 'The suggestion did not include every selected material.' };
    }
    ordered.push({ materialId, qtyPerUnit: row.qtyPerUnit, wastagePercent: row.wastagePercent });
  }
  return { ok: true, quantities: ordered };
}
