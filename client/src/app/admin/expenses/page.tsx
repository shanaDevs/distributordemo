'use client';

import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { 
  Banknote, Plus, Search, Filter, Calendar, 
  ChevronRight, ChevronDown, MoreHorizontal, 
  Trash2, Pencil, Receipt, ArrowUpRight, 
  ArrowDownRight, Wallet, History, Tag
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PageLayout } from '@/components/layout/page-layout';
import { PageTransition, AnimatedCard } from '@/components/motion';
import { TableSkeleton } from '@/components/ui/skeleton-loaders';
import { TablePagination } from '@/components/ui/table-pagination';
import { ALL_ROWS_LIMIT, DEFAULT_PAGE_SIZE, resolveApiLimit, type PageSizeOption } from '@/lib/pagination';
import { expensesApi } from '@/lib/api/expenses';
import type { ExpenseItem, ExpenseCategoryItem } from '@/lib/api/expenses';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { formatAmount } from '@/lib/format-amount';

function formatCurrency(amount: number): string {
  return formatAmount(amount);
}

// Recursive Category Selector
function CategoryOption({ 
  category, 
  level = 0, 
  onSelect, 
  selectedId 
}: { 
  category: ExpenseCategoryItem; 
  level?: number; 
  onSelect: (id: number) => void;
  selectedId?: number | null;
}) {
  return (
    <>
      <SelectItem 
        value={String(category.id)} 
        className="cursor-pointer"
      >
        <span style={{ paddingLeft: `${level * 12}px` }}>
          {level > 0 ? '↳ ' : ''}{category.name}
        </span>
      </SelectItem>
      {category.children?.map(child => (
        <CategoryOption 
          key={child.id} 
          category={child} 
          level={level + 1} 
          onSelect={onSelect} 
          selectedId={selectedId} 
        />
      ))}
    </>
  );
}

export default function ExpensesPage() {
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [filterCategoryId, setFilterCategoryId] = useState<string>('ALL');
  const [editingExpense, setEditingExpense] = useState<ExpenseItem | null>(null);

  // Form State
  const [formCategoryId, setFormCategoryId] = useState<string>('');
  const [formAmount, setFormAmount] = useState<string>('');
  const [formDate, setFormDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [formNotes, setFormNotes] = useState<string>('');
  const [formPaymentMethod, setFormPaymentMethod] = useState<string>('Cash');
  const [formRefNo, setFormRefNo] = useState<string>('');

  const { data: listData, isLoading } = useQuery({
    queryKey: ['expenses', 'list', page, pageSize, filterCategoryId],
    queryFn: () => expensesApi.list({
      page,
      limit: resolveApiLimit(pageSize),
      categoryId: filterCategoryId !== 'ALL' ? filterCategoryId : undefined,
    }),
  });

  const { data: statsData } = useQuery({
    queryKey: ['expenses', 'stats', filterCategoryId],
    queryFn: () => expensesApi.list({
      limit: ALL_ROWS_LIMIT,
      categoryId: filterCategoryId !== 'ALL' ? filterCategoryId : undefined,
    }),
  });

  const { data: categoryTree = [] } = useQuery({
    queryKey: ['expenses', 'categories', 'tree'],
    queryFn: () => expensesApi.categoryTree(),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => expensesApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setIsDialogOpen(false);
      resetForm();
      toast.success('Expense recorded successfully');
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Failed to record expense'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => expensesApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      setIsDialogOpen(false);
      setEditingExpense(null);
      resetForm();
      toast.success('Expense updated successfully');
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Failed to update expense'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => expensesApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success('Expense deleted');
    },
    onError: (e: any) => toast.error(e.response?.data?.message || 'Failed to delete expense'),
  });

  const resetForm = () => {
    setFormCategoryId('');
    setFormAmount('');
    setFormDate(format(new Date(), 'yyyy-MM-dd'));
    setFormNotes('');
    setFormPaymentMethod('Cash');
    setFormRefNo('');
    setEditingExpense(null);
  };

  const handleEdit = (expense: ExpenseItem) => {
    setEditingExpense(expense);
    setFormCategoryId(String(expense.expenseCategoryId));
    setFormAmount(String(expense.amount));
    setFormDate(format(new Date(expense.expenseDate), 'yyyy-MM-dd'));
    setFormNotes(expense.notes || '');
    setFormPaymentMethod(expense.paymentMethod || 'Cash');
    setFormRefNo(expense.referenceNumber || '');
    setIsDialogOpen(true);
  };

  const handleSubmit = () => {
    if (!formCategoryId || !formAmount) {
      toast.error('Please fill in required fields');
      return;
    }

    const data = {
      categoryId: parseInt(formCategoryId),
      amount: parseFloat(formAmount),
      expenseDate: formDate,
      notes: formNotes,
      paymentMethod: formPaymentMethod,
      referenceNumber: formRefNo
    };

    if (editingExpense) {
      updateMutation.mutate({ id: editingExpense.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const expenses = listData?.items ?? [];
  const statsExpenses = statsData?.items ?? [];

  const filteredExpenses = useMemo(() => {
    return expenses.filter(e => 
      e.category?.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (e.notes && e.notes.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (e.referenceNumber && e.referenceNumber.toLowerCase().includes(searchQuery.toLowerCase()))
    );
  }, [expenses, searchQuery]);

  const stats = useMemo(() => {
    const total = statsExpenses.reduce((acc, curr) => acc + Number(curr.amount), 0);
    const today = statsExpenses
      .filter(e => format(new Date(e.expenseDate), 'yyyy-MM-dd') === format(new Date(), 'yyyy-MM-dd'))
      .reduce((acc, curr) => acc + Number(curr.amount), 0);
    const thisMonth = statsExpenses
      .filter(e => format(new Date(e.expenseDate), 'MM-yyyy') === format(new Date(), 'MM-yyyy'))
      .reduce((acc, curr) => acc + Number(curr.amount), 0);
    
    return { total, today, thisMonth };
  }, [statsExpenses]);

  return (
    <PageTransition>
      <PageLayout
        title="Expenses"
        breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Finance' }, { label: 'Expenses' }]}
        actions={
          <Button onClick={() => { resetForm(); setIsDialogOpen(true); }} className="bg-primary hover:bg-primary/90 shadow-lg shadow-primary/20 rounded-xl px-6">
            <Plus className="w-4 h-4 mr-2" />
            Add Expense
          </Button>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
          <AnimatedCard index={0}>
            <Card className="border-border bg-card shadow-sm overflow-hidden relative group">
              <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent pointer-events-none" />
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground flex items-center justify-between">
                  Total Expenses
                  <Wallet className="w-4 h-4 text-primary" />
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-foreground">{formatCurrency(stats.total)}</div>
                <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                  All time records
                </p>
              </CardContent>
            </Card>
          </AnimatedCard>
          
          <AnimatedCard index={1}>
            <Card className="border-border bg-card shadow-sm overflow-hidden relative group">
              <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 to-transparent pointer-events-none" />
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground flex items-center justify-between">
                  This Month
                  <Calendar className="w-4 h-4 text-emerald-500" />
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-foreground">{formatCurrency(stats.thisMonth)}</div>
                <p className="text-xs text-emerald-600 dark:text-emerald-400 mt-1 flex items-center gap-1">
                  <ArrowUpRight className="w-3 h-3" /> Month to date
                </p>
              </CardContent>
            </Card>
          </AnimatedCard>

          <AnimatedCard index={2}>
            <Card className="border-border bg-card shadow-sm overflow-hidden relative group">
              <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-transparent pointer-events-none" />
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground flex items-center justify-between">
                  Today
                  <History className="w-4 h-4 text-blue-500" />
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-foreground">{formatCurrency(stats.today)}</div>
                <p className="text-xs text-blue-600 dark:text-blue-400 mt-1 flex items-center gap-1">
                  <ArrowDownRight className="w-3 h-3" /> New entries today
                </p>
              </CardContent>
            </Card>
          </AnimatedCard>
        </div>

        <Card className="border-border/50 bg-card/50 backdrop-blur-xl shadow-lg rounded-2xl overflow-hidden">
          <CardHeader className="border-b border-border/50 pb-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <CardTitle className="text-xl font-bold text-foreground flex items-center gap-2">
                  <Receipt className="w-5 h-5 text-primary" />
                  Expense History
                </CardTitle>
                <CardDescription>
                  Keep track of all business expenditures and categories.
                </CardDescription>
              </div>
              <div className="flex flex-col md:flex-row gap-2">
                <div className="relative w-full md:w-64">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search expenses..."
                    value={searchQuery}
                    onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
                    className="pl-9 border-border/50 bg-background/50 rounded-xl w-full"
                  />
                </div>
                <Select value={filterCategoryId} onValueChange={(v) => { setFilterCategoryId(v); setPage(1); }}>
                  <SelectTrigger className="w-full md:w-48 border-border/50 bg-background/50 rounded-xl">
                    <SelectValue placeholder="All Categories" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl border-border">
                    <SelectItem value="ALL">All Categories</SelectItem>
                    {categoryTree.map(cat => (
                      <CategoryOption key={cat.id} category={cat} onSelect={() => {}} />
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-6">
                <TableSkeleton rows={5} cols={5} />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b border-border/50 bg-muted/20">
                      <th className="px-6 py-4 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">Date</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">Category</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">Notes</th>
                      <th className="px-6 py-4 text-left text-xs font-semibold text-muted-foreground uppercase tracking-wider">Amount</th>
                      <th className="px-6 py-4 text-right text-xs font-semibold text-muted-foreground uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/30">
                    {filteredExpenses.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-6 py-12 text-center text-muted-foreground">
                          No expenses found.
                        </td>
                      </tr>
                    ) : (
                      filteredExpenses.map((expense) => (
                        <tr key={expense.id} className="hover:bg-muted/30 transition-colors group">
                          <td className="px-6 py-4 whitespace-nowrap text-sm">
                            <div className="font-medium text-foreground">
                              {format(new Date(expense.expenseDate), 'dd MMM yyyy')}
                            </div>
                            <div className="text-[10px] text-muted-foreground">
                              {format(new Date(expense.createdAt || ''), 'HH:mm')}
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium">
                              <Tag className="w-3 h-3" />
                              {expense.category?.name}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <div className="text-sm text-foreground line-clamp-1 max-w-xs" title={expense.notes || ''}>
                              {expense.notes || <span className="text-muted-foreground italic text-xs">No notes</span>}
                            </div>
                            {expense.referenceNumber && (
                              <div className="text-[10px] text-muted-foreground mt-0.5">
                                Ref: {expense.referenceNumber}
                              </div>
                            )}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-foreground">
                            {formatCurrency(Number(expense.amount))}
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap text-right">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground">
                                  <MoreHorizontal className="w-4 h-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="rounded-xl border-border">
                                <DropdownMenuItem onClick={() => handleEdit(expense)} className="cursor-pointer gap-2">
                                  <Pencil className="w-4 h-4" /> Edit
                                </DropdownMenuItem>
                                <DropdownMenuItem 
                                  onClick={() => confirm('Delete this expense?') && deleteMutation.mutate(expense.id)}
                                  className="cursor-pointer text-destructive focus:text-destructive gap-2"
                                >
                                  <Trash2 className="w-4 h-4" /> Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
            <div className="px-6 pb-4">
              <TablePagination
                page={page}
                pageSize={pageSize}
                totalItems={listData?.total ?? 0}
                onPageChange={setPage}
                onPageSizeChange={(s) => { setPageSize(s); setPage(1); }}
                className="border-t-0 pt-0 mt-0"
              />
            </div>
          </CardContent>
        </Card>

        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent className="sm:max-w-[425px] rounded-2xl border-border bg-card">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-primary" />
                {editingExpense ? 'Edit Expense' : 'Add New Expense'}
              </DialogTitle>
              <DialogDescription>
                Record a business expense. Select a category and enter the amount.
              </DialogDescription>
            </DialogHeader>
            <div className="grid gap-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="category">Category <span className="text-destructive">*</span></Label>
                <Select value={formCategoryId} onValueChange={setFormCategoryId}>
                  <SelectTrigger className="rounded-xl border-border/50 bg-background/50">
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl border-border max-h-60">
                    {categoryTree.map(cat => (
                      <CategoryOption key={cat.id} category={cat} onSelect={() => {}} />
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="amount">Amount <span className="text-destructive">*</span></Label>
                <div className="relative">
                  <Banknote className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="amount"
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={formAmount}
                    onChange={(e) => setFormAmount(e.target.value)}
                    className="pl-9 rounded-xl border-border/50 bg-background/50"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="date">Date</Label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
                    <Input
                      id="date"
                      type="date"
                      value={formDate}
                      onChange={(e) => setFormDate(e.target.value)}
                      className="pl-9 rounded-xl border-border/50 bg-background/50"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="method">Payment Method</Label>
                  <Select value={formPaymentMethod} onValueChange={setFormPaymentMethod}>
                    <SelectTrigger className="rounded-xl border-border/50 bg-background/50">
                      <SelectValue placeholder="Method" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl border-border">
                      <SelectItem value="Cash">Cash</SelectItem>
                      <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                      <SelectItem value="Cheque">Cheque</SelectItem>
                      <SelectItem value="Card">Card</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="refNo">Reference Number</Label>
                <Input
                  id="refNo"
                  placeholder="e.g. Bill #, Transaction ID"
                  value={formRefNo}
                  onChange={(e) => setFormRefNo(e.target.value)}
                  className="rounded-xl border-border/50 bg-background/50"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="notes">Notes</Label>
                <Input
                  id="notes"
                  placeholder="What was this for?"
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="rounded-xl border-border/50 bg-background/50"
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsDialogOpen(false)} className="rounded-xl">
                Cancel
              </Button>
              <Button 
                onClick={handleSubmit} 
                className="rounded-xl"
                disabled={createMutation.isPending || updateMutation.isPending}
              >
                {editingExpense ? 'Save Changes' : 'Record Expense'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </PageLayout>
    </PageTransition>
  );
}
