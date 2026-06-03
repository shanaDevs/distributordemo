'use client';

import { useState, useMemo } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, UserMinus, MapPin, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { PageLayout } from '@/components/layout/page-layout';
import { PageTransition } from '@/components/motion';
import { TableSkeleton } from '@/components/ui/skeleton-loaders';
import { TablePagination } from '@/components/ui/table-pagination';
import { DEFAULT_PAGE_SIZE, paginateClient, type PageSizeOption } from '@/lib/pagination';
import { CustomerCombobox } from '@/components/ui/customer-combobox';
import { routesApi, customersApi } from '@/lib/api';
import type { CustomerItem } from '@/lib/api/customers';
import { toast } from 'sonner';

export default function RouteDetailPage() {
  const params = useParams();
  const queryClient = useQueryClient();
  const routeId = Number(params.id);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);

  const { data: route, isLoading: routeLoading } = useQuery({
    queryKey: ['routes', routeId],
    queryFn: () => routesApi.getById(routeId),
    enabled: !Number.isNaN(routeId),
  });

  const { data: customersOnRouteData } = useQuery({
    queryKey: ['customers', 'list', { routeId }],
    queryFn: () => customersApi.list({ limit: 500, routeId }),
    enabled: !Number.isNaN(routeId),
  });

  const { data: allCustomersData, isLoading: customersLoading } = useQuery({
    queryKey: ['customers', 'list', 'all'],
    queryFn: () => customersApi.list({ limit: 500 }),
    enabled: !Number.isNaN(routeId),
  });

  const addCustomerMutation = useMutation({
    mutationFn: (customerId: number) => routesApi.addCustomer(routeId, customerId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['routes'] });
      queryClient.invalidateQueries({ queryKey: ['routes', routeId] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      toast.success('Customer added to route');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to add customer'),
  });

  const removeCustomerMutation = useMutation({
    mutationFn: (customerId: number) => routesApi.removeCustomer(routeId, customerId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['routes'] });
      queryClient.invalidateQueries({ queryKey: ['routes', routeId] });
      toast.success('Customer removed from route');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to remove customer'),
  });

  const routeCustomersFromApi = (customersOnRouteData?.items ?? []) as CustomerItem[];
  const routeCustomersFromRoute = (route?.customers ?? []) as {
    id: number;
    name: string;
    nic?: string;
    mobile?: string;
    address?: string;
  }[];
  const routeCustomers = routeCustomersFromApi.length > 0
    ? routeCustomersFromApi
    : routeCustomersFromRoute;
  const allCustomers = (allCustomersData?.items ?? []) as CustomerItem[];
  const notOnRoute = allCustomers.filter(
    (c) => !routeCustomers.some((rc) => rc.id === c.id)
  );

  const paginatedCustomers = useMemo(
    () => paginateClient(routeCustomers, page, pageSize),
    [routeCustomers, page, pageSize],
  );

  if (Number.isNaN(routeId)) {
    return (
      <PageTransition>
        <PageLayout
          title="Invalid Route"
          breadcrumbs={[
            { label: 'Admin', href: '/admin' },
            { label: 'Routes', href: '/admin/routes' },
            { label: 'Detail' },
          ]}
        >
          <p className="text-muted-foreground">Invalid route ID.</p>
        </PageLayout>
      </PageTransition>
    );
  }

  return (
    <PageTransition>
      <PageLayout
        title={route?.name ?? 'Route'}
        breadcrumbs={[
          { label: 'Admin', href: '/admin' },
          { label: 'Routes', href: '/admin/routes' },
          { label: route?.name ?? '...' },
        ]}
        actions={
          <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
            <CustomerCombobox
              customers={notOnRoute.map((c) => ({
                id: c.id,
                name: c.name,
                nic: c.nic,
                mobile: c.mobile,
              }))}
              onSelect={(id) => addCustomerMutation.mutate(id)}
              placeholder="Search by name, NIC, or mobile..."
              isLoading={customersLoading}
              triggerLabel="Add Customer to Route"
            />
          </motion.div>
        }
      >
        {routeLoading ? (
          <TableSkeleton rows={5} cols={4} />
        ) : (
          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="text-foreground flex items-center gap-2">
                <MapPin className="h-5 w-5" />
                Customers on this route
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                {routeCustomers.length} customer{routeCustomers.length !== 1 ? 's' : ''}. Add or remove below.
              </p>
            </CardHeader>
            <CardContent>
              {routeCustomers.length === 0 ? (
                <div className="py-12 text-center text-muted-foreground">
                  <User className="h-12 w-12 mx-auto opacity-50 mb-2" />
                  <p>No customers on this route yet.</p>
                  <CustomerCombobox
                    customers={notOnRoute.map((c) => ({
                      id: c.id,
                      name: c.name,
                      nic: c.nic,
                      mobile: c.mobile,
                    }))}
                    onSelect={(id) => addCustomerMutation.mutate(id)}
                    placeholder="Search by name, NIC, or mobile..."
                    isLoading={customersLoading}
                    triggerLabel="Add Customer to Route"
                    className="mt-4"
                  />
                </div>
              ) : (
                <>
                  <div className="hidden md:block overflow-x-auto rounded-lg border border-border">
                    <Table>
                      <TableHeader>
                        <TableRow className="border-border hover:bg-transparent">
                          <TableHead className="text-muted-foreground">Name</TableHead>
                          <TableHead className="text-muted-foreground">NIC</TableHead>
                          <TableHead className="text-muted-foreground">Mobile</TableHead>
                          <TableHead className="w-[100px] text-muted-foreground">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        <AnimatePresence>
                          {paginatedCustomers.items.map((cust, i) => (
                            <motion.tr
                              key={cust.id}
                              initial={{ opacity: 0, y: 4 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, x: -8 }}
                              transition={{ delay: i * 0.03, duration: 0.2 }}
                              className="border-border hover:bg-muted/50 transition-colors"
                            >
                              <TableCell className="font-medium text-foreground">
                                {cust.name}
                              </TableCell>
                              <TableCell className="font-mono text-muted-foreground">
                                {cust.nic ?? '—'}
                              </TableCell>
                              <TableCell className="text-muted-foreground">
                                {cust.mobile ?? '—'}
                              </TableCell>
                              <TableCell>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="text-destructive hover:bg-destructive/10"
                                  onClick={() => {
                                    if (
                                      confirm('Remove this customer from the route?')
                                    )
                                      removeCustomerMutation.mutate(cust.id);
                                  }}
                                  disabled={removeCustomerMutation.isPending}
                                >
                                  <UserMinus className="w-4 h-4 mr-1" />
                                  Remove
                                </Button>
                              </TableCell>
                            </motion.tr>
                          ))}
                        </AnimatePresence>
                      </TableBody>
                    </Table>
                  </div>
                  <div className="md:hidden space-y-3">
                    <AnimatePresence>
                      {paginatedCustomers.items.map((cust, i) => (
                        <motion.div
                          key={cust.id}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ delay: i * 0.03 }}
                          className="rounded-xl border border-border bg-card p-4"
                        >
                          <p className="font-semibold text-foreground">
                            {cust.name}
                          </p>
                          <p className="text-xs text-muted-foreground font-mono mt-0.5">
                            {cust.nic ?? '—'}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {cust.mobile ?? '—'}
                          </p>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive hover:bg-destructive/10 mt-2 w-full"
                            onClick={() => {
                              if (confirm('Remove from route?'))
                                removeCustomerMutation.mutate(cust.id);
                            }}
                            disabled={removeCustomerMutation.isPending}
                          >
                            <UserMinus className="w-4 h-4 mr-1" />
                            Remove from route
                          </Button>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
                  <TablePagination
                    page={page}
                    pageSize={pageSize}
                    totalItems={routeCustomers.length}
                    onPageChange={setPage}
                    onPageSizeChange={(s) => {
                      setPageSize(s);
                      setPage(1);
                    }}
                  />
                </>
              )}
            </CardContent>
          </Card>
        )}
      </PageLayout>
    </PageTransition>
  );
}
