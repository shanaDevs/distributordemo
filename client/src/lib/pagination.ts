export type PageSizeOption = 25 | 50 | 100 | 'all';

export const PAGE_SIZE_OPTIONS: PageSizeOption[] = [25, 50, 100, 'all'];

export const DEFAULT_PAGE_SIZE: PageSizeOption = 25;

/** Large limit sent to API when user selects "All". */
export const ALL_ROWS_LIMIT = 999_999;

export function resolveApiLimit(pageSize: PageSizeOption): number {
  return pageSize === 'all' ? ALL_ROWS_LIMIT : pageSize;
}

export function computeTotalPages(totalItems: number, pageSize: PageSizeOption): number {
  if (pageSize === 'all' || totalItems <= 0) return 1;
  return Math.max(1, Math.ceil(totalItems / pageSize));
}

export function paginateClient<T>(items: T[], page: number, pageSize: PageSizeOption) {
  const totalItems = items.length;
  const totalPages = computeTotalPages(totalItems, pageSize);
  const safePage = Math.min(Math.max(1, page), totalPages);

  if (pageSize === 'all') {
    return { items, totalPages: 1, totalItems, page: 1, startIndex: totalItems ? 1 : 0, endIndex: totalItems };
  }

  const start = (safePage - 1) * pageSize;
  const end = Math.min(start + pageSize, totalItems);
  return {
    items: items.slice(start, end),
    totalPages,
    totalItems,
    page: safePage,
    startIndex: totalItems ? start + 1 : 0,
    endIndex: end,
  };
}

export function pageSizeLabel(size: PageSizeOption): string {
  return size === 'all' ? 'All' : String(size);
}
