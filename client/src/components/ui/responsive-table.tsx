'use client';

import * as React from 'react';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

export interface ResponsiveTableColumn<T> {
  key: string;
  header: string;
  cell?: (item: T) => React.ReactNode;
  accessor?: keyof T | ((item: T) => React.ReactNode);
  className?: string;
  hideOnMobile?: boolean;
}

interface ResponsiveTableProps<T> {
  data: T[];
  columns: ResponsiveTableColumn<T>[];
  keyExtractor: (item: T) => string | number;
  onRowClick?: (item: T) => void;
  isLoading?: boolean;
  mobileCardTitle?: (item: T) => React.ReactNode;
  emptyMessage?: string;
  className?: string;
}

export function ResponsiveTable<T>({
  data,
  columns,
  keyExtractor,
  onRowClick,
  isLoading,
  mobileCardTitle,
  emptyMessage = 'No data',
  className,
}: ResponsiveTableProps<T>) {
  const getCellValue = (item: T, col: ResponsiveTableColumn<T>): React.ReactNode => {
    if (col.cell) return col.cell(item);
    if (typeof col.accessor === 'function') return col.accessor(item);
    if (col.accessor && typeof col.accessor === 'string') {
      const val = item[col.accessor as keyof T];
      return val != null ? String(val) : '—';
    }
    return '—';
  };

  if (isLoading) return null; // Caller should render skeleton

  if (!data.length) {
    return (
      <div className={cn('rounded-xl border border-border bg-card py-12 text-center text-muted-foreground', className)}>
        {emptyMessage}
      </div>
    );
  }

  return (
    <>
      {/* Desktop: table */}
      <div className={cn('hidden md:block overflow-x-auto rounded-xl border border-border bg-card', className)}>
        <Table>
          <TableHeader>
            <TableRow className="border-border hover:bg-transparent">
              {columns.map((col) => (
                <TableHead key={col.key} className={cn('text-muted-foreground', col.className)}>
                  {col.header}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((item) => (
              <TableRow
                key={keyExtractor(item)}
                className={cn(
                  'border-border cursor-pointer transition-colors',
                  onRowClick && 'hover:bg-muted/50'
                )}
                onClick={() => onRowClick?.(item)}
              >
                {columns.map((col) => (
                  <TableCell key={col.key} className={col.className}>
                    {getCellValue(item, col)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Mobile: cards */}
      <div className="md:hidden space-y-3">
        {data.map((item) => (
          <div
            key={keyExtractor(item)}
            role={onRowClick ? 'button' : undefined}
            tabIndex={onRowClick ? 0 : undefined}
            onClick={() => onRowClick?.(item)}
            onKeyDown={(e) => onRowClick && (e.key === 'Enter' || e.key === ' ') && e.preventDefault()}
            className={cn(
              'rounded-xl border border-border bg-card p-4 shadow-sm transition-colors',
              onRowClick && 'active:bg-muted/50'
            )}
          >
            {(mobileCardTitle || (() => null))(item)}
            <dl className="mt-2 grid gap-2">
              {columns.filter((c) => !c.hideOnMobile).map((col) => (
                <div key={col.key} className="flex justify-between gap-2 text-sm">
                  <dt className="text-muted-foreground">{col.header}</dt>
                  <dd className="font-medium text-foreground truncate">{getCellValue(item, col)}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </>
  );
}
