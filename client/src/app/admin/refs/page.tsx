'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { UserRound, Pencil, Trash2, Plus, Search, Phone, Mail, MapPin, Send } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { PageLayout } from '@/components/layout/page-layout';
import { PageTransition } from '@/components/motion';
import { TableSkeleton } from '@/components/ui/skeleton-loaders';
import { TablePagination } from '@/components/ui/table-pagination';
import { DEFAULT_PAGE_SIZE, resolveApiLimit, type PageSizeOption } from '@/lib/pagination';
import { refsApi } from '@/lib/api';
import type { RefItem } from '@/lib/api/refs';
import { toast } from 'sonner';

interface RefFormValues {
  name: string;
  mobile: string;
  email: string;
  address: string;
  notes: string;
}

const emptyForm: RefFormValues = {
  name: '',
  mobile: '',
  email: '',
  address: '',
  notes: '',
};

export default function RefsPage() {
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingRef, setEditingRef] = useState<RefItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RefItem | null>(null);
  const [form, setForm] = useState<RefFormValues>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);

  const { data: listData, isLoading } = useQuery({
    queryKey: ['refs', 'list', page, pageSize, searchQuery],
    queryFn: () =>
      refsApi.list({
        page,
        limit: resolveApiLimit(pageSize),
        search: searchQuery.trim() || undefined,
      }),
  });

  const createMutation = useMutation({
    mutationFn: (data: RefFormValues) =>
      refsApi.create({
        name: data.name.trim(),
        mobile: data.mobile.trim() || undefined,
        email: data.email.trim() || undefined,
        address: data.address.trim() || undefined,
        notes: data.notes.trim() || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['refs'] });
      setDialogOpen(false);
      resetForm();
      toast.success('Ref added successfully');
    },
    onError: (e: Error) => {
      setFormError(e.message);
      toast.error(e.message);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: RefFormValues }) =>
      refsApi.update(id, {
        name: data.name.trim(),
        mobile: data.mobile.trim() || undefined,
        email: data.email.trim() || undefined,
        address: data.address.trim() || undefined,
        notes: data.notes.trim() || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['refs'] });
      setDialogOpen(false);
      setEditingRef(null);
      resetForm();
      toast.success('Ref updated successfully');
    },
    onError: (e: Error) => {
      setFormError(e.message);
      toast.error(e.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => refsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['refs'] });
      setDeleteTarget(null);
      toast.success('Ref deleted');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to delete'),
  });

  const sendEmailMutation = useMutation({
    mutationFn: (id: number) => refsApi.sendWelcomeEmail(id),
    onSuccess: (res) => {
      toast.success(res?.message || 'Verification and login email sent');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to send email'),
  });

  function resetForm() {
    setForm(emptyForm);
    setEditingRef(null);
    setFormError(null);
  }

  function openAddDialog() {
    resetForm();
    setDialogOpen(true);
  }

  function openEditDialog(ref: RefItem) {
    setEditingRef(ref);
    setForm({
      name: ref.name,
      mobile: ref.mobile ?? '',
      email: ref.email ?? '',
      address: ref.address ?? '',
      notes: ref.notes ?? '',
    });
    setFormError(null);
    setDialogOpen(true);
  }

  useEffect(() => {
    if (!dialogOpen) setFormError(null);
  }, [dialogOpen]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!form.name.trim()) {
      setFormError('Name is required.');
      return;
    }
    if (editingRef) {
      updateMutation.mutate({ id: editingRef.id, data: form });
    } else {
      createMutation.mutate(form);
    }
  }

  const refs = listData?.items ?? [];
  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <PageTransition>
      <PageLayout
        title="Ref Registration"
        breadcrumbs={[
          { label: 'Admin', href: '/admin' },
          { label: 'Ref Registration' },
        ]}
        actions={
          <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
            <Button onClick={openAddDialog}>
              <Plus className="w-4 h-4 mr-2" />
              Add New Ref
            </Button>
          </motion.div>
        }
      >
        {/* Stats */}
        <div className="grid gap-4 md:grid-cols-2 mb-4">
          <Card className="border-border bg-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <UserRound className="w-4 h-4" />
                Total Refs
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-bold text-foreground">{listData?.total ?? 0}</p>
            </CardContent>
          </Card>
        </div>

        {/* Table card */}
        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="text-foreground flex items-center gap-2">
              <UserRound className="h-5 w-5" />
              Refs (Referrals)
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Manage referral contacts. Refs can be linked to customers during registration.
            </p>
            <div className="relative mt-3 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, mobile, or email..."
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
                className="pl-9 border-border bg-background"
              />
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <TableSkeleton rows={6} cols={5} />
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden md:block overflow-x-auto rounded-lg border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border hover:bg-transparent">
                        <TableHead className="text-muted-foreground">Name</TableHead>
                        <TableHead className="text-muted-foreground">Mobile</TableHead>
                        <TableHead className="text-muted-foreground">Email</TableHead>
                        <TableHead className="text-muted-foreground">Address</TableHead>
                        <TableHead className="w-[140px] text-muted-foreground text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <AnimatePresence>
                        {refs.map((ref, i) => (
                          <motion.tr
                            key={ref.id}
                            initial={{ opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            transition={{ delay: i * 0.03, duration: 0.2 }}
                            className="border-b border-border hover:bg-muted/50 transition-colors"
                          >
                            <TableCell className="font-medium text-foreground">{ref.name}</TableCell>
                            <TableCell className="text-muted-foreground">
                              {ref.mobile ? (
                                <span className="flex items-center gap-1">
                                  <Phone className="h-3 w-3" /> {ref.mobile}
                                </span>
                              ) : '—'}
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {ref.email ? (
                                <span className="flex items-center gap-1">
                                  <Mail className="h-3 w-3" /> {ref.email}
                                </span>
                              ) : '—'}
                            </TableCell>
                            <TableCell className="text-muted-foreground max-w-[200px] truncate">
                              {ref.address || '—'}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-primary hover:bg-primary/10"
                                  onClick={() => sendEmailMutation.mutate(ref.id)}
                                  disabled={!ref.email || sendEmailMutation.isPending}
                                  aria-label="Send login email"
                                  title={ref.email ? 'Send verify & login email' : 'Add an email first'}
                                >
                                  <Send className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                  onClick={() => openEditDialog(ref)}
                                  aria-label="Edit"
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-destructive hover:bg-destructive/10"
                                  onClick={() => setDeleteTarget(ref)}
                                  aria-label="Delete"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </motion.tr>
                        ))}
                      </AnimatePresence>
                    </TableBody>
                  </Table>
                </div>

                {/* Mobile cards */}
                <div className="md:hidden space-y-3">
                  <AnimatePresence>
                    {refs.map((ref, i) => (
                      <motion.div
                        key={ref.id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0 }}
                        transition={{ delay: i * 0.03 }}
                        className="rounded-xl border border-border bg-card p-4"
                      >
                        <p className="font-semibold text-foreground">{ref.name}</p>
                        {ref.mobile && (
                          <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                            <Phone className="h-3 w-3" /> {ref.mobile}
                          </p>
                        )}
                        {ref.email && (
                          <p className="text-sm text-muted-foreground flex items-center gap-1 mt-0.5">
                            <Mail className="h-3 w-3" /> {ref.email}
                          </p>
                        )}
                        {ref.address && (
                          <p className="text-sm text-muted-foreground flex items-center gap-1 mt-0.5 truncate">
                            <MapPin className="h-3 w-3 flex-shrink-0" /> {ref.address}
                          </p>
                        )}
                        <div className="flex gap-2 mt-3">
                          <Button
                            variant="outline"
                            size="sm"
                            className="flex-1"
                            disabled={!ref.email || sendEmailMutation.isPending}
                            onClick={() => sendEmailMutation.mutate(ref.id)}
                          >
                            <Send className="w-4 h-4 mr-1" />
                            Send Email
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="flex-1"
                            onClick={() => openEditDialog(ref)}
                          >
                            <Pencil className="w-4 h-4 mr-1" />
                            Edit
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="flex-1 text-destructive border-destructive/50"
                            onClick={() => setDeleteTarget(ref)}
                          >
                            <Trash2 className="w-4 h-4 mr-1" />
                            Delete
                          </Button>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>

                {refs.length === 0 && !isLoading && (
                  <p className="py-8 text-center text-muted-foreground">
                    {searchQuery.trim()
                      ? 'No refs match your search.'
                      : 'No refs yet. Add one to get started.'}
                  </p>
                )}

                <TablePagination
                  page={page}
                  pageSize={pageSize}
                  totalItems={listData?.total ?? 0}
                  onPageChange={setPage}
                  onPageSizeChange={(s) => { setPageSize(s); setPage(1); }}
                />
              </>
            )}
          </CardContent>
        </Card>

        {/* Add / Edit Dialog */}
        <Dialog
          open={dialogOpen}
          onOpenChange={(open) => !open && (setDialogOpen(false), resetForm())}
        >
          <DialogContent className="sm:max-w-md border-border bg-background">
            <DialogHeader>
              <DialogTitle className="text-foreground">
                {editingRef ? 'Edit Ref' : 'Add New Ref'}
              </DialogTitle>
              <DialogDescription>
                {editingRef
                  ? 'Update referral contact details below.'
                  : 'Register a new referral contact. Only name is required.'}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              {formError && (
                <div className="rounded-lg border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                  {formError}
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="ref-name" className="text-foreground">
                  Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="ref-name"
                  placeholder="Full name"
                  className="border-border bg-background"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ref-mobile" className="text-foreground">
                  Mobile (optional)
                </Label>
                <Input
                  id="ref-mobile"
                  placeholder="e.g. 0771234567"
                  className="border-border bg-background"
                  value={form.mobile}
                  onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ref-email" className="text-foreground">
                  Email (optional)
                </Label>
                <Input
                  id="ref-email"
                  type="email"
                  placeholder="email@example.com"
                  className="border-border bg-background"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ref-address" className="text-foreground">
                  Address (optional)
                </Label>
                <Input
                  id="ref-address"
                  placeholder="Address"
                  className="border-border bg-background"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ref-notes" className="text-foreground">
                  Notes (optional)
                </Label>
                <Input
                  id="ref-notes"
                  placeholder="Any additional notes..."
                  className="border-border bg-background"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDialogOpen(false)}
                >
                  Cancel
                </Button>
                <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
                  <Button type="submit" disabled={isPending}>
                    {editingRef
                      ? isPending ? 'Saving...' : 'Save'
                      : isPending ? 'Adding...' : 'Add Ref'}
                  </Button>
                </motion.div>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Delete confirmation */}
        <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
          <AlertDialogContent className="border-border bg-background">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-foreground">Delete ref?</AlertDialogTitle>
              <AlertDialogDescription>
                This will permanently delete &quot;{deleteTarget?.name}&quot;. Customers linked to this ref will have their ref removed.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
                disabled={deleteMutation.isPending}
              >
                {deleteMutation.isPending ? 'Deleting...' : 'Delete'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </PageLayout>
    </PageTransition>
  );
}
