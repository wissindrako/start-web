import { z } from 'zod';

/**
 * Numbered pages for the lists that grow every year (requirements,
 * processes, contracts…): the server filters, orders, counts and returns
 * only the rows of the page asked for, so the screen never piles up rows.
 * The order must be stable (the sort columns plus the id), so no row repeats
 * or goes missing between pages.
 */

/** Rows per page to choose from, and the one by default */
export const PAGE_SIZES = [5, 10, 25, 50, 100] as const;
export const PAGE_SIZE = 5;

/** The rows per page in a URL: one of the choices, else the default */
export const zPageSizeParam = () =>
  z.coerce
    .number()
    .refine((size) => (PAGE_SIZES as readonly number[]).includes(size))
    .optional()
    .catch(undefined);

/** What every paged list asks for, besides its own filters (page from 1) */
export const zPageInput = () =>
  z.object({
    page: z.coerce.number().int().min(1).prefault(1),
    pageSize: z.coerce.number().int().min(1).max(100).prefault(PAGE_SIZE),
  });

/** A page: its rows and how many match in all */
export const zPage = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    total: z.number().int(),
    page: z.number().int(),
    pageSize: z.number().int(),
  });

/** Prisma arguments of a page */
export const pageArgs = (input: { page: number; pageSize: number }) => ({
  skip: (input.page - 1) * input.pageSize,
  take: input.pageSize,
});

/** How many pages hold `total` rows (at least one) */
export const pageCount = (total: number, pageSize: number) =>
  Math.max(1, Math.ceil(total / pageSize));

/**
 * The page numbers to show in the pager: the first, the last, and the ones
 * around the current; `null` is a gap ("…")
 */
export const pagerItems = (page: number, count: number) => {
  const shown = new Set(
    [1, count, page - 1, page, page + 1].filter((n) => n >= 1 && n <= count)
  );
  // A gap of a single page shows that page instead of "…"
  if (shown.has(3) && count >= 3) shown.add(2);
  if (shown.has(count - 2) && count >= 3) shown.add(count - 1);
  const sorted = [...shown].sort((a, b) => a - b);
  const items: (number | null)[] = [];
  sorted.forEach((n, index) => {
    if (index > 0 && n - sorted[index - 1]! > 1) items.push(null);
    items.push(n);
  });
  return items;
};

/** Sorted by one column, the way TanStack Table keeps it */
export type Sorting = { id: string; desc: boolean }[];

/** The sort a list asks for: a column of its own and the direction */
export const zSortInput = <K extends string>(keys: readonly [K, ...K[]]) =>
  z.object({
    sortBy: z.enum(keys).optional(),
    sortDesc: z.boolean().optional(),
  });

/** Sort in the URL: "object" ascending, "-object" descending */
export const parseSortParam = (
  param: string | undefined,
  keys: readonly string[]
): Sorting => {
  if (!param) return [];
  const desc = param.startsWith('-');
  const id = desc ? param.slice(1) : param;
  return keys.includes(id) ? [{ id, desc }] : [];
};

export const toSortParam = (sorting: Sorting) => {
  const first = sorting[0];
  if (!first) return undefined;
  return first.desc ? `-${first.id}` : first.id;
};
