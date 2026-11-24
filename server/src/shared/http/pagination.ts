import type { Query } from 'mongoose';

/** Keep this aligned with the client's pagination constants. */
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

export interface PageQuery {
  page: number;
  pageSize: number;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  pageCount: number;
  /** Totals for the same filter across every page, keyed by status or similar. */
  counts?: Record<string, number>;
}

function positiveInt(value: unknown, fallback: number, max = Number.POSITIVE_INFINITY) {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN;
  if (!Number.isInteger(parsed) || parsed < 1) return fallback;
  return Math.min(parsed, max);
}

/** Reads `?page=&pageSize=` from a query string. Invalid values fall back to defaults. */
export function readPageQuery(source: unknown): PageQuery {
  const record =
    source && typeof source === 'object' ? (source as { page?: unknown; pageSize?: unknown }) : {};
  return {
    page: positiveInt(record.page, 1),
    pageSize: positiveInt(record.pageSize, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE),
  };
}

export function toPage<T>(items: T[], total: number, paging: PageQuery, counts?: Record<string, number>): Page<T> {
  const pageCount = Math.max(1, Math.ceil(total / paging.pageSize));
  const page: Page<T> = {
    items,
    page: paging.page,
    pageSize: paging.pageSize,
    total,
    pageCount,
  };
  if (counts) page.counts = counts;
  return page;
}

/**
 * Applies skip/limit and counts the same filter. The query should already
 * include its sort, populate, and lean — this only bounds the rows.
 */
export async function paginate<T>(
  query: Query<T[], T>,
  filter: Record<string, unknown>,
  paging: PageQuery,
): Promise<Page<T>> {
  const [items, total] = await Promise.all([
    query.skip((paging.page - 1) * paging.pageSize).limit(paging.pageSize).exec(),
    query.model.countDocuments(filter).exec(),
  ]);
  return toPage(items, total, paging);
}

type Counter = {
  countDocuments(filter: Record<string, unknown>): PromiseLike<number>;
};

/** One count per known value, using the same filter the page was built from. */
export async function countBy(
  model: Counter,
  filter: Record<string, unknown>,
  field: string,
  values: readonly string[],
): Promise<Record<string, number>> {
  const pairs = await Promise.all(
    values.map(async (value) => {
      const count = await model.countDocuments({ ...filter, [field]: value });
      return [value, count] as const;
    }),
  );
  return Object.fromEntries(pairs);
}
