'use client';

import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  PAGE_SIZE_OPTIONS,
  computeTotalPages,
  pageSizeLabel,
  type PageSizeOption,
} from '@/lib/pagination';
import { cn } from '@/lib/utils';

export interface TablePaginationProps {
  page: number;
  pageSize: PageSizeOption;
  totalItems: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: PageSizeOption) => void;
  className?: string;
  /** Hide when there is nothing to show */
  hideWhenEmpty?: boolean;
}

export function TablePagination({
  page,
  pageSize,
  totalItems,
  onPageChange,
  onPageSizeChange,
  className,
  hideWhenEmpty = false,
}: TablePaginationProps) {
  const totalPages = computeTotalPages(totalItems, pageSize);
  const safePage = Math.min(Math.max(1, page), totalPages);

  if (hideWhenEmpty && totalItems === 0) return null;

  const start = pageSize === 'all' || totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end =
    pageSize === 'all' || totalItems === 0
      ? totalItems
      : Math.min(safePage * pageSize, totalItems);

  return (
    <div
      className={cn(
        'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-t border-border/50 pt-4 mt-4',
        className,
      )}
    >
      <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
        <span>
          {totalItems === 0 ? (
            'No records'
          ) : (
            <>
              Showing <span className="font-semibold text-foreground">{start}</span>
              {' – '}
              <span className="font-semibold text-foreground">{end}</span>
              {' of '}
              <span className="font-semibold text-foreground">{totalItems}</span>
            </>
          )}
        </span>
        <div className="flex items-center gap-2">
          <span className="text-xs uppercase tracking-wide font-medium">Rows</span>
          <Select
            value={String(pageSize)}
            onValueChange={(v) => onPageSizeChange(v === 'all' ? 'all' : (Number(v) as PageSizeOption))}
          >
            <SelectTrigger className="h-8 w-[88px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZE_OPTIONS.map((opt) => (
                <SelectItem key={String(opt)} value={String(opt)}>
                  {pageSizeLabel(opt)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {totalItems > 0 && pageSize !== 'all' && totalPages > 1 && (
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={safePage <= 1}
            onClick={() => onPageChange(1)}
            aria-label="First page"
          >
            <ChevronsLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-[100px] text-center text-sm text-muted-foreground px-2">
            Page <span className="font-semibold text-foreground">{safePage}</span> of{' '}
            <span className="font-semibold text-foreground">{totalPages}</span>
          </span>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            aria-label="Next page"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="h-8 w-8"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(totalPages)}
            aria-label="Last page"
          >
            <ChevronsRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
