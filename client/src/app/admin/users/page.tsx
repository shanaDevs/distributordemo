'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Plus, Pencil, Trash2, Eye, Users, Search, ChevronDown, X, Phone, Mail, MapPin, Calendar, UserRound } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from '@/components/ui/sheet';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PageLayout } from '@/components/layout/page-layout';
import { PageTransition } from '@/components/motion';
import { TableSkeleton } from '@/components/ui/skeleton-loaders';
import { useCan } from '@/hooks/useCan';
import { usersApi, rolesApi, refsApi } from '@/lib/api';
import type { User } from '@/types';
import type { RefItem } from '@/lib/api/refs';
import { TablePagination } from '@/components/ui/table-pagination';
import { DEFAULT_PAGE_SIZE, resolveApiLimit, type PageSizeOption } from '@/lib/pagination';
import { toast } from 'sonner';
import { format } from 'date-fns';

function StatusBadge({ status }: { status?: string }) {
  if (status === 'Active')
    return <Badge className="bg-emerald-100 text-emerald-800 border-0">Active</Badge>;
  if (status === 'Deactive')
    return <Badge variant="destructive" className="border-0">Deactive</Badge>;
  return <Badge variant="secondary">{status ?? '—'}</Badge>;
}

interface RefOption {
  id: number;
  name: string;
  mobile?: string | null;
}

function RefSelector({
  refs,
  value,
  onValueChange,
  isLoading,
}: {
  refs: RefOption[];
  value: number | null;
  onValueChange: (id: number | null) => void;
  isLoading?: boolean;
}) {
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);

  const filtered = useMemo(
    () =>
      refs.filter(
        (r) =>
          r.name.toLowerCase().includes(search.toLowerCase()) ||
          (r.mobile && r.mobile.includes(search))
      ),
    [refs, search]
  );

  const selected = refs.find((r) => r.id === value);

  return (
    <div className="relative mt-1">
      <button
        type="button"
        className="flex items-center justify-between w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground hover:bg-muted/50 transition-colors"
        onClick={() => setOpen((v) => !v)}
      >
        <span className={selected ? 'text-foreground' : 'text-muted-foreground'}>
          {isLoading ? 'Loading...' : selected ? selected.name : 'Select a ref (optional)'}
        </span>
        <div className="flex items-center gap-1">
          {value !== null && (
            <span
              role="button"
              className="text-muted-foreground hover:text-destructive p-0.5"
              onClick={(e) => { e.stopPropagation(); onValueChange(null); }}
            >
              <X className="w-3 h-3" />
            </span>
          )}
          <ChevronDown className="w-4 h-4 text-muted-foreground" />
        </div>
      </button>

      {open && (
        <div className="absolute z-[100] mt-1 w-full rounded-md border border-border bg-popover shadow-lg overflow-hidden">
          <div className="p-2 border-b border-border">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                autoFocus
                className="w-full pl-7 pr-3 py-1.5 text-sm bg-background border border-border rounded outline-none"
                placeholder="Search refs..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
          <ul className="max-h-48 overflow-y-auto">
            <li
              className="px-3 py-2 text-sm cursor-pointer hover:bg-muted/60 text-muted-foreground italic"
              onClick={() => { onValueChange(null); setOpen(false); }}
            >
              No ref
            </li>
            {filtered.map((r) => (
              <li
                key={r.id}
                className={`px-3 py-2 text-sm cursor-pointer hover:bg-muted/60 ${
                  value === r.id ? 'bg-primary/10 text-primary font-medium' : 'text-foreground'
                }`}
                onClick={() => { onValueChange(r.id); setOpen(false); }}
              >
                {r.name}
              </li>
            ))}
          </ul>
        </div>
      )}
      {open && <div className="fixed inset-0 z-50" onClick={() => setOpen(false)} />}
    </div>
  );
}

export default function UsersPage() {
  const queryClient = useQueryClient();
  const canCreate = useCan('users', 'create');
  const canUpdate = useCan('users', 'update');
  const canDelete = useCan('users', 'delete');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [search, setSearch] = useState('');
  const [detailUser, setDetailUser] = useState<User | null>(null);
  const [detailRefId, setDetailRefId] = useState<number | null>(null);
  const [formUser, setFormUser] = useState<Partial<User> & { password?: string } | null>(null);
  const [roleOptions, setRoleOptions] = useState<{ id: number; name: string }[]>([]);

  const { data: detailRef, isLoading: detailRefLoading } = useQuery({
    queryKey: ['refs', 'detail', detailRefId],
    queryFn: () => (detailRefId ? refsApi.getById(detailRefId) : null),
    enabled: !!detailRefId,
  });

  const { data: summary } = useQuery({
    queryKey: ['users', 'summary'],
    queryFn: () => usersApi.summary(),
  });

  const { data: roles } = useQuery({
    queryKey: ['roles'],
    queryFn: () => rolesApi.list(),
  });

  const { data: refsData } = useQuery({
    queryKey: ['refs', 'list', ''],
    queryFn: () => refsApi.list({ limit: 200 }),
  });
  const refOptions = refsData?.items ?? [];

  useEffect(() => {
    if (roles?.length) setRoleOptions(roles.map((r) => ({ id: r.id, name: r.name })));
  }, [roles]);

  const { data: listData, isLoading } = useQuery({
    queryKey: ['users', 'list', page, pageSize, search],
    queryFn: () => usersApi.list({ page, limit: resolveApiLimit(pageSize), search: search || undefined }),
  });

  const createMutation = useMutation({
    mutationFn: (data: Parameters<typeof usersApi.create>[0]) => usersApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setFormUser(null);
      toast.success('User created');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to create user'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Parameters<typeof usersApi.update>[1] }) =>
      usersApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setFormUser(null);
      setDetailUser(null);
      toast.success('User updated');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to update user'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => usersApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setDetailUser(null);
      toast.success('User deleted');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to delete user'),
  });

  const handleSubmit = () => {
    if (!formUser) return;
    if (formUser.id) {
      const { id, ...data } = formUser as User & { password?: string; refId?: number | null };
      updateMutation.mutate({ id: id as number, data: { ...data, password: formUser.password || undefined, refId: (formUser as any).refId ?? undefined } });
    } else {
      const name = [formUser.firstName, formUser.lastName].filter(Boolean).join(' ') || formUser.userName || '';
      createMutation.mutate({
        name,
        email: formUser.userName || '',
        password: (formUser as { password?: string }).password || '',
        mobile: formUser.phone || '',
        address: formUser.address,
        status: formUser.status as 'Active' | 'Deactive',
        roleId: formUser.roleId,
        refId: (formUser as any).refId ?? undefined,
      });
    }
  };

  const users = listData?.items ?? [];

  return (
    <PageTransition>
      <PageLayout
        title="User Management"
        breadcrumbs={[
          { label: 'Admin', href: '/admin' },
          { label: 'User Management' },
        ]}
        actions={
          canCreate ? (
            <Button onClick={() => setFormUser({ firstName: '', lastName: '', userName: '', phone: '', status: 'Active' })}>
              <Plus className="w-4 h-4 mr-2" />
              Add User
            </Button>
          ) : null
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="border-border bg-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Active Users</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                <Users className="w-8 h-8 text-primary" />
                <span className="text-2xl font-bold text-foreground">{summary?.activeUsers ?? 0}</span>
              </div>
            </CardContent>
          </Card>
          <Card className="border-border bg-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Total Users</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                <Users className="w-8 h-8 text-muted-foreground" />
                <span className="text-2xl font-bold text-foreground">{summary?.totalUsers ?? 0}</span>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="border-border bg-card mt-4">
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="text-foreground">Users</CardTitle>
            <Input
              placeholder="Search by name, email, code..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="max-w-xs border-border bg-background"
            />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <TableSkeleton rows={5} cols={7} />
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto rounded-lg border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border hover:bg-transparent">
                        <TableHead className="text-muted-foreground">Code</TableHead>
                        <TableHead className="text-muted-foreground">Name</TableHead>
                        <TableHead className="text-muted-foreground">Email</TableHead>
                        <TableHead className="text-muted-foreground">Phone</TableHead>
                        <TableHead className="text-muted-foreground">Status</TableHead>
                        <TableHead className="text-muted-foreground">Role</TableHead>
                        <TableHead className="text-muted-foreground">Ref</TableHead>
                        <TableHead className="w-[100px] text-muted-foreground">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {users.map((u, i) => (
                        <TableRow
                          key={u.id}
                          className="border-border cursor-pointer hover:bg-muted/50 transition-colors"
                          onClick={() => setDetailUser(u)}
                        >
                          <TableCell className="font-mono">{u.userCode ?? '—'}</TableCell>
                          <TableCell>{[u.firstName, u.lastName].filter(Boolean).join(' ') || u.userName}</TableCell>
                          <TableCell>{u.userName}</TableCell>
                          <TableCell>{u.phone ?? '—'}</TableCell>
                          <TableCell><StatusBadge status={u.status} /></TableCell>
                          <TableCell>{u.role?.name ?? '—'}</TableCell>
                          <TableCell>
                            {u.ref ? (
                              <button
                                type="button"
                                className="text-primary hover:underline font-medium"
                                onClick={(e) => { e.stopPropagation(); setDetailRefId(u.ref?.id ?? null); }}
                              >
                                {u.ref.name}
                              </button>
                            ) : '—'}
                          </TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <div className="flex gap-1">
                              <Button variant="ghost" size="icon" asChild title="View">
                                <Link href={`/admin/users/${u.id}`}>
                                  <Eye className="w-4 h-4" />
                                </Link>
                              </Button>
                              {canUpdate && (
                                <Button variant="ghost" size="icon" onClick={() => setFormUser({ ...u, password: undefined })} title="Edit">
                                  <Pencil className="w-4 h-4" />
                                </Button>
                              )}
                              {canDelete && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="text-destructive hover:text-destructive hover:bg-destructive/10"
                                  onClick={() => {
                                    if (confirm('Soft delete this user?')) deleteMutation.mutate(u.id);
                                  }}
                                  title="Delete"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                {/* Mobile card view */}
                <div className="md:hidden space-y-3">
                  {users.map((u, i) => (
                    <motion.div
                      key={u.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.04, duration: 0.25 }}
                      role="button"
                      tabIndex={0}
                      onClick={() => setDetailUser(u)}
                      onKeyDown={(e) => e.key === 'Enter' && setDetailUser(u)}
                      className="rounded-xl border border-border bg-card p-4 shadow-sm active:bg-muted/50"
                    >
                      <p className="font-semibold text-foreground">
                        {[u.firstName, u.lastName].filter(Boolean).join(' ') || u.userName}
                      </p>
                      <p className="text-sm text-muted-foreground mt-0.5">{u.userName}</p>
                      <div className="mt-2 flex items-center justify-between">
                        <StatusBadge status={u.status} />
                        <span className="text-xs text-muted-foreground">{u.role?.name ?? '—'}</span>
                      </div>
                    </motion.div>
                  ))}
                </div>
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

      <Sheet open={!!detailUser} onOpenChange={(open) => !open && setDetailUser(null)}>
        <SheetContent side="right" className="sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle>User Details</SheetTitle>
          </SheetHeader>
          {detailUser && (
            <div className="grid gap-4 py-4">
              <div>
                <Label className="text-slate-500">Code</Label>
                <p className="font-mono">{detailUser.userCode ?? '—'}</p>
              </div>
              <div>
                <Label className="text-slate-500">Name</Label>
                <p>{[detailUser.firstName, detailUser.lastName].filter(Boolean).join(' ') || detailUser.userName}</p>
              </div>
              <div>
                <Label className="text-slate-500">Email</Label>
                <p>{detailUser.userName}</p>
              </div>
              <div>
                <Label className="text-slate-500">Phone</Label>
                <p>{detailUser.phone ?? '—'}</p>
              </div>
              <div>
                <Label className="text-slate-500">Address</Label>
                <p>{detailUser.address ?? '—'}</p>
              </div>
              <div>
                <Label className="text-slate-500">Status</Label>
                <p><StatusBadge status={detailUser.status} /></p>
              </div>
              <div>
                <Label className="text-slate-500">Role</Label>
                <p>{detailUser.role?.name ?? '—'}</p>
              </div>
            </div>
          )}
          <SheetFooter>
            {detailUser && canUpdate && (
              <Button onClick={() => { setFormUser({ ...detailUser, password: undefined }); setDetailUser(null); }}>
                Edit
              </Button>
            )}
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <Sheet open={!!formUser} onOpenChange={(open) => !open && setFormUser(null)}>
        <SheetContent side="right" className="sm:max-w-md overflow-y-auto">
          <SheetHeader>
            <SheetTitle>{formUser?.id ? 'Edit User' : 'Add User'}</SheetTitle>
          </SheetHeader>
          {formUser && (
            <div className="grid gap-4 py-4">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label>First name</Label>
                  <Input
                    value={formUser.firstName ?? ''}
                    onChange={(e) => setFormUser({ ...formUser, firstName: e.target.value })}
                    placeholder="First name"
                  />
                </div>
                <div>
                  <Label>Last name</Label>
                  <Input
                    value={formUser.lastName ?? ''}
                    onChange={(e) => setFormUser({ ...formUser, lastName: e.target.value })}
                    placeholder="Last name"
                  />
                </div>
              </div>
              <div>
                <Label>Email</Label>
                <Input
                  type="email"
                  value={formUser.userName ?? ''}
                  onChange={(e) => setFormUser({ ...formUser, userName: e.target.value })}
                  placeholder="email@example.com"
                  disabled={!!formUser.id}
                />
              </div>
              <div>
                <Label>Phone</Label>
                <Input
                  value={formUser.phone ?? ''}
                  onChange={(e) => setFormUser({ ...formUser, phone: e.target.value })}
                  placeholder="Phone"
                />
              </div>
              <div>
                <Label>Address</Label>
                <Input
                  value={formUser.address ?? ''}
                  onChange={(e) => setFormUser({ ...formUser, address: e.target.value })}
                  placeholder="Address"
                />
              </div>
              <div>
                <Label>Status</Label>
                <Select
                  value={formUser.status ?? 'Active'}
                  onValueChange={(v) => setFormUser({ ...formUser, status: v as 'Active' | 'Deactive' })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Active">Active</SelectItem>
                    <SelectItem value="Deactive">Deactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Role</Label>
                <Select
                  value={String(formUser.roleId ?? formUser.role?.name ?? '')}
                  onValueChange={(v) => setFormUser({ ...formUser, roleId: parseInt(v, 10) })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select role" />
                  </SelectTrigger>
                  <SelectContent>
                    {roleOptions.map((r) => (
                      <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {!formUser.id && (
                <div>
                  <Label>Password</Label>
                  <Input
                    type="password"
                    value={(formUser as { password?: string }).password ?? ''}
                    onChange={(e) => setFormUser({ ...formUser, password: e.target.value } as typeof formUser)}
                    placeholder="Password"
                  />
                </div>
              )}
              <div>
                <Label>Ref (optional)</Label>
                <RefSelector
                  refs={refOptions}
                  value={(formUser as any).refId ?? null}
                  onValueChange={(id) => setFormUser({ ...formUser, refId: id } as any)}
                />
              </div>
            </div>
          )}
          <SheetFooter>
            {formUser && (
              <>
                <Button variant="outline" onClick={() => setFormUser(null)}>Cancel</Button>
                <Button
                  onClick={handleSubmit}
                  disabled={createMutation.isPending || updateMutation.isPending}
                >
                  {formUser.id ? 'Update' : 'Create'}
                </Button>
              </>
            )}
          </SheetFooter>
        </SheetContent>
      </Sheet>

      {/* Ref Details Drawer */}
      <Sheet open={!!detailRefId} onOpenChange={(open) => !open && setDetailRefId(null)}>
        <SheetContent className="sm:max-w-md p-0 border-l border-border bg-background/95 backdrop-blur-xl">
          <div className="h-32 bg-gradient-to-br from-primary/20 via-primary/5 to-transparent relative overflow-hidden">
            <div className="absolute -right-8 -top-8 w-32 h-32 bg-primary/10 rounded-full blur-3xl" />
            <div className="absolute -left-4 -bottom-4 w-24 h-24 bg-primary/5 rounded-full blur-2xl" />
            
            <SheetHeader className="p-6 pb-0 relative z-10">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-primary flex items-center justify-center shadow-lg shadow-primary/20 ring-4 ring-background">
                  <UserRound className="h-6 w-6 text-primary-foreground" />
                </div>
                <div>
                  <SheetTitle className="text-xl font-bold tracking-tight text-foreground">Referrer Profile</SheetTitle>
                  <SheetDescription className="text-xs uppercase tracking-widest font-medium opacity-70">
                    ID: REF-{String(detailRef?.id ?? 0).padStart(4, '0')}
                  </SheetDescription>
                </div>
              </div>
            </SheetHeader>
          </div>

          <div className="px-6 -mt-6 relative z-20 overflow-y-auto max-h-[calc(100vh-128px)] pb-10">
            {detailRefLoading ? (
              <div className="space-y-6 mt-12">
                <div className="h-24 bg-muted animate-pulse rounded-2xl" />
                <div className="h-48 bg-muted animate-pulse rounded-2xl" />
              </div>
            ) : detailRef ? (
              <div className="space-y-6">
                {/* Primary Info Card */}
                <Card className="border-border/50 shadow-sm overflow-hidden bg-card/50 backdrop-blur-sm">
                  <CardContent className="p-5">
                    <h3 className="text-2xl font-bold text-foreground mb-1">{detailRef.name}</h3>
                    <p className="text-sm text-muted-foreground flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5" />
                      Partner since {detailRef.createdAt ? format(new Date(detailRef.createdAt), 'MMMM yyyy') : '—'}
                    </p>
                  </CardContent>
                </Card>

                {/* Contact Section */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground ml-1">Contact Information</h4>
                  <div className="grid gap-3">
                    {[
                      { icon: Phone, label: 'Mobile', value: detailRef.mobile, color: 'bg-blue-500/10 text-blue-500' },
                      { icon: Mail, label: 'Email', value: detailRef.email, color: 'bg-purple-500/10 text-purple-500' },
                      { icon: MapPin, label: 'Address', value: detailRef.address, color: 'bg-amber-500/10 text-amber-500' },
                    ].map((item, idx) => item.value && (
                      <div key={idx} className="group flex items-center gap-4 p-3 rounded-xl border border-border/50 bg-background/50 hover:bg-muted/50 hover:border-primary/20 transition-all duration-300">
                        <div className={`w-10 h-10 rounded-lg ${item.color} flex items-center justify-center flex-shrink-0 transition-transform group-hover:scale-110`}>
                          <item.icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[10px] uppercase font-bold text-muted-foreground tracking-tight leading-none mb-1">{item.label}</p>
                          <p className="text-sm font-medium text-foreground truncate">{item.value}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Notes Section */}
                {detailRef.notes && (
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground ml-1">Internal Notes</h4>
                    <div className="p-4 rounded-xl border border-border/50 bg-muted/20 relative overflow-hidden group">
                      <div className="absolute top-0 left-0 w-1 h-full bg-primary/40" />
                      <p className="text-sm text-foreground/80 italic leading-relaxed whitespace-pre-wrap">
                        &ldquo;{detailRef.notes}&rdquo;
                      </p>
                    </div>
                  </div>
                )}

                {/* Associated Customers */}
                {detailRef.customers && detailRef.customers.length > 0 && (
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground ml-1">Associated Customers ({detailRef.customers.length})</h4>
                    <div className="grid gap-2 max-h-48 overflow-y-auto pr-1">
                      {detailRef.customers.map((c: any) => (
                        <div key={c.id} className="p-3 rounded-xl border border-border/50 bg-background hover:bg-muted/30 transition-colors flex items-center justify-between">
                          <div>
                            <p className="text-sm font-bold text-foreground">{c.name}</p>
                            {c.companyName && <p className="text-xs text-muted-foreground">{c.companyName}</p>}
                          </div>
                          {c.phone && <span className="text-xs font-medium text-muted-foreground bg-muted px-2 py-1 rounded-md">{c.phone}</span>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Metadata */}
                <div className="pt-6 border-t border-border/50">
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground uppercase tracking-widest font-bold">
                    <span>System Record</span>
                    <span>Last Updated: {detailRef.updatedAt ? format(new Date(detailRef.updatedAt), 'PP') : '—'}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-20 text-center space-y-4">
                <div className="w-20 h-20 bg-muted rounded-full flex items-center justify-center mx-auto opacity-20">
                  <UserRound className="w-10 h-10" />
                </div>
                <p className="text-muted-foreground font-medium">Ref information not found.</p>
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
      </PageLayout>
    </PageTransition>
  );
}
