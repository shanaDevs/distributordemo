'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import { Plus, MapPin, Pencil, Trash2, Search } from 'lucide-react';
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
import { DEFAULT_PAGE_SIZE, paginateClient, type PageSizeOption } from '@/lib/pagination';
import { routesApi } from '@/lib/api';
import type { RouteItem } from '@/lib/api/routes';
import { toast } from 'sonner';

export default function RoutesPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingRoute, setEditingRoute] = useState<RouteItem | null>(null);
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<RouteItem | null>(null);

  const { data: routes = [], isLoading } = useQuery({
    queryKey: ['routes'],
    queryFn: () => routesApi.list(),
  });

  const filteredRoutes = useMemo(() => {
    if (!searchQuery.trim()) return routes;
    const q = searchQuery.trim().toLowerCase();
    return routes.filter((r) => r.name.toLowerCase().includes(q));
  }, [routes, searchQuery]);

  const { items: paginatedRoutes, totalItems } = useMemo(
    () => paginateClient(filteredRoutes, page, pageSize),
    [filteredRoutes, page, pageSize],
  );

  const createMutation = useMutation({
    mutationFn: (data: { name: string; description?: string }) => routesApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['routes'] });
      setDialogOpen(false);
      resetForm();
      toast.success('Route created');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to create route'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: { name: string; description?: string } }) =>
      routesApi.update(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['routes'] });
      setDialogOpen(false);
      setEditingRoute(null);
      resetForm();
      toast.success('Route updated');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to update route'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => routesApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['routes'] });
      setDeleteTarget(null);
      toast.success('Route deleted');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to delete route'),
  });

  function resetForm() {
    setFormName('');
    setFormDescription('');
    setEditingRoute(null);
  }

  function openAddDialog() {
    resetForm();
    setEditingRoute(null);
    setDialogOpen(true);
  }

  function openEditDialog(route: RouteItem) {
    setEditingRoute(route);
    setFormName(route.name);
    setFormDescription(route.description ?? '');
    setDialogOpen(true);
  }

  function handleDialogSubmit(e: React.FormEvent) {
    e.preventDefault();
    const name = formName.trim();
    if (!name) {
      toast.error('Route name is required');
      return;
    }
    if (editingRoute) {
      updateMutation.mutate({
        id: editingRoute.id,
        data: { name, description: formDescription.trim() || undefined },
      });
    } else {
      createMutation.mutate({ name, description: formDescription.trim() || undefined });
    }
  }

  function handleRowClick(route: RouteItem) {
    router.push(`/admin/routes/${route.id}`);
  }

  return (
    <PageTransition>
      <PageLayout
        title="Route Management"
        breadcrumbs={[
          { label: 'Admin', href: '/admin' },
          { label: 'Routes' },
        ]}
        actions={
          <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
            <Button onClick={openAddDialog}>
              <Plus className="w-4 h-4 mr-2" />
              Add New Route
            </Button>
          </motion.div>
        }
      >
        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="text-foreground flex items-center gap-2">
              <MapPin className="h-5 w-5" />
              Routes
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              Click a row to view customers on that route. Use the search bar to filter by name.
            </p>
            <div className="relative mt-3 max-w-sm">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search routes by name..."
                value={searchQuery}
                onChange={(e) => { setSearchQuery(e.target.value); setPage(1); }}
                className="pl-9 border-border bg-background"
              />
            </div>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <TableSkeleton rows={5} cols={3} />
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto rounded-lg border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border hover:bg-transparent">
                        <TableHead className="text-muted-foreground">Route Name</TableHead>
                        <TableHead className="text-muted-foreground">Customer Count</TableHead>
                        <TableHead className="w-[120px] text-muted-foreground text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginatedRoutes.map((route, i) => (
                        <motion.tr
                          key={route.id}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.04, duration: 0.25 }}
                          className="border-border cursor-pointer hover:bg-muted/50 transition-colors"
                          onClick={() => handleRowClick(route)}
                        >
                          <TableCell className="font-medium text-foreground">
                            {route.name}
                          </TableCell>
                          <TableCell className="text-muted-foreground">
                            {route.customerCount ?? 0}
                          </TableCell>
                          <TableCell
                            className="text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                onClick={() => openEditDialog(route)}
                                aria-label="Edit route"
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-destructive hover:bg-destructive/10"
                                onClick={() => setDeleteTarget(route)}
                                aria-label="Delete route"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </motion.tr>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <div className="md:hidden space-y-3">
                  {paginatedRoutes.map((route, i) => (
                    <motion.div
                      key={route.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.04, duration: 0.25 }}
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.99 }}
                      role="button"
                      tabIndex={0}
                      onClick={() => router.push(`/admin/routes/${route.id}`)}
                      onKeyDown={(e) =>
                        (e.key === 'Enter' || e.key === ' ') && router.push(`/admin/routes/${route.id}`)
                      }
                      className="rounded-xl border border-border bg-card p-4 shadow-sm active:bg-muted/50"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-foreground">{route.name}</p>
                          <p className="text-sm text-muted-foreground mt-0.5">
                            {route.customerCount ?? 0} customer{(route.customerCount ?? 0) !== 1 ? 's' : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => openEditDialog(route)}
                            aria-label="Edit"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive"
                            onClick={() => setDeleteTarget(route)}
                            aria-label="Delete"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </div>
                {filteredRoutes.length === 0 && !isLoading && (
                  <p className="py-8 text-center text-muted-foreground">
                    {searchQuery.trim() ? 'No routes match your search.' : 'No routes yet. Add one to get started.'}
                  </p>
                )}

                <TablePagination
                  page={page}
                  pageSize={pageSize}
                  totalItems={totalItems}
                  onPageChange={setPage}
                  onPageSizeChange={(s) => { setPageSize(s); setPage(1); }}
                />
              </>
            )}
          </CardContent>
        </Card>

        {/* Add / Edit Route Dialog */}
        <Dialog open={dialogOpen} onOpenChange={(open) => !open && (setDialogOpen(false), resetForm())}>
          <DialogContent className="sm:max-w-md border-border bg-background">
            <DialogHeader>
              <DialogTitle className="text-foreground">
                {editingRoute ? 'Edit Route' : 'Add New Route'}
              </DialogTitle>
              <DialogDescription>
                {editingRoute
                  ? 'Update the route name and description.'
                  : 'Create a new delivery route. You can assign customers to it from the route detail page.'}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleDialogSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="route-name" className="text-foreground">Route Name</Label>
                <Input
                  id="route-name"
                  placeholder="e.g. Colombo North"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="border-border bg-background"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="route-desc" className="text-foreground">Description (optional)</Label>
                <Input
                  id="route-desc"
                  placeholder="Brief description of the route"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  className="border-border bg-background"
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
                <Button
                  type="submit"
                  disabled={
                    createMutation.isPending ||
                    updateMutation.isPending ||
                    !formName.trim()
                  }
                >
                  {editingRoute
                    ? (updateMutation.isPending ? 'Saving...' : 'Save')
                    : (createMutation.isPending ? 'Adding...' : 'Add Route')}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Delete confirmation AlertDialog */}
        <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
          <AlertDialogContent className="border-border bg-background">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-foreground">Delete route?</AlertDialogTitle>
              <AlertDialogDescription>
                This will remove the route &quot;{deleteTarget?.name}&quot;. Customers assigned to this route will not be deleted, but they will no longer be linked to this route. This action cannot be undone.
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
