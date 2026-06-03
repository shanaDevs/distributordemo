'use client';

import React, { useState } from 'react';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Search, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSettings } from '@/hooks/use-settings';

export interface Column<T> {
    header: string;
    accessorKey: keyof T | string;
    isPrice?: boolean;
    align?: 'left' | 'center' | 'right';
    cell?: (item: T) => React.ReactNode;
}

export interface SmartTableProps<T> {
    data: T[];
    columns: Column<T>[];
    searchKey?: keyof T;
    searchPlaceholder?: string;
    pageSize?: number;
    isLoading?: boolean;
    onRowClick?: (item: T) => void;

    // External Pagination
    totalItems?: number;
    page?: number;
    onPageChange?: (page: number) => void;
}

export function SmartTable<T extends { id?: number | string }>({
    data,
    columns,
    searchKey,
    searchPlaceholder = 'Search...',
    pageSize = 10,
    isLoading = false,
    onRowClick,
    totalItems,
    page,
    onPageChange,
}: SmartTableProps<T>) {
    const { formatPrice } = useSettings();

    const [searchQuery, setSearchQuery] = useState('');
    const [internalPage, setInternalPage] = useState(1);

    const isExternalPagination = page !== undefined && onPageChange !== undefined && totalItems !== undefined;
    const currentPage = isExternalPagination ? page : internalPage;

    // Dynamic filtering
    const filteredData = React.useMemo(() => {
        if (!searchQuery || !searchKey) return data;
        const lowerQuery = searchQuery.toLowerCase();
        return data.filter((item) => {
            const val = item[searchKey as keyof T];
            return val && String(val).toLowerCase().includes(lowerQuery);
        });
    }, [data, searchQuery, searchKey]);

    // Pagination logic
    const resolvedTotalItems = isExternalPagination ? totalItems : filteredData.length;
    const totalPages = Math.ceil(resolvedTotalItems / pageSize) || 1;

    const paginatedData = isExternalPagination
        ? data // Trust external data to be already paginated
        : filteredData.slice((currentPage - 1) * pageSize, currentPage * pageSize);

    const handlePageChange = (newPage: number) => {
        if (newPage >= 1 && newPage <= totalPages) {
            if (isExternalPagination) {
                onPageChange(newPage);
            } else {
                setInternalPage(newPage);
            }
        }
    };

    return (
        <div className="space-y-4">
            {/* Search Top Bar */}
            {searchKey && (
                <div className="flex items-center gap-2 max-w-sm relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                        placeholder={searchPlaceholder}
                        className="pl-10"
                        value={searchQuery}
                        onChange={(e) => {
                            setSearchQuery(e.target.value);
                            handlePageChange(1);
                        }}
                    />
                </div>
            )}

            {/* Smart Table Container */}
            <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-sm">
                <Table>
                    <TableHeader className="bg-muted/50">
                        <TableRow>
                            {columns.map((col, index) => (
                                <TableHead
                                    key={index}
                                    className={`font-semibold text-foreground ${col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : ''
                                        }`}
                                >
                                    {col.header}
                                </TableHead>
                            ))}
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {isLoading ? (
                            <TableRow>
                                <TableCell colSpan={columns.length} className="h-32 text-center text-muted-foreground">
                                    <div className="flex justify-center items-center gap-3">
                                        <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary"></div>
                                        Processing...
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : paginatedData.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={columns.length} className="h-32 text-center text-muted-foreground">
                                    No data available.
                                </TableCell>
                            </TableRow>
                        ) : (
                            paginatedData.map((item, rowIndex) => (
                                <TableRow
                                    key={item.id ?? rowIndex}
                                    className={`transition-colors ${onRowClick ? 'cursor-pointer hover:bg-muted/50' : ''}`}
                                    onClick={() => onRowClick && onRowClick(item)}
                                >
                                    {columns.map((col, colIndex) => {
                                        const value = item[col.accessorKey as keyof T];
                                        return (
                                            <TableCell
                                                key={colIndex}
                                                className={`py-3 ${col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : ''
                                                    }`}
                                            >
                                                {col.cell ? (
                                                    col.cell(item)
                                                ) : col.isPrice && (typeof value === 'number' || typeof value === 'string') ? (
                                                    <span className="font-medium">{formatPrice(value)}</span>
                                                ) : (
                                                    <span className="text-muted-foreground">{String(value || '—')}</span>
                                                )}
                                            </TableCell>
                                        );
                                    })}
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>

                {/* Pagination Controls */}
                {!isLoading && resolvedTotalItems > pageSize && (
                    <div className="flex items-center justify-between p-4 border-t border-border bg-muted/30">
                        <p className="text-sm text-muted-foreground">
                            Showing {(currentPage - 1) * pageSize + 1} to{' '}
                            {Math.min(currentPage * pageSize, resolvedTotalItems)} of {resolvedTotalItems} records
                        </p>
                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={currentPage === 1}
                                onClick={() => handlePageChange(currentPage - 1)}
                            >
                                <ChevronLeft className="w-4 h-4" />
                            </Button>
                            <span className="text-sm px-3 font-medium">
                                Page {currentPage} of {totalPages}
                            </span>
                            <Button
                                variant="outline"
                                size="sm"
                                disabled={currentPage >= totalPages}
                                onClick={() => handlePageChange(currentPage + 1)}
                            >
                                <ChevronRight className="w-4 h-4" />
                            </Button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

// Example usage to provide context for AI or dev:
/*
<SmartTable
    data={products}
    columns={[
        { header: 'Product Name', accessorKey: 'name' },
        { header: 'Category', accessorKey: 'categoryName' },
        { header: 'Price', accessorKey: 'sellingPrice', isPrice: true, align: 'right' },
        { header: 'Stock', accessorKey: 'stockQuantity', align: 'center' },
        {
            header: 'Actions',
            accessorKey: 'actions',
            align: 'right',
            cell: (item) => <Button onClick={() => alert(item.id)}>Edit</Button>,
        }
    ]}
    searchKey="name"
    searchPlaceholder="Search products..."
/>
*/
