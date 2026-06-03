'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion, AnimatePresence } from 'framer-motion';
import { User as UserIcon, Shield } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { PageLayout } from '@/components/layout/page-layout';
import { PageTransition } from '@/components/motion';
import { Skeleton } from '@/components/ui/skeleton';
import { usersApi } from '@/lib/api';
import type { User } from '@/types';
import { toast } from 'sonner';

const ACTIONS = ['create', 'read', 'update', 'delete'] as const;
const MODULES: { resource: string; label: string }[] = [
  { resource: 'customers', label: 'Customers' },
  { resource: 'routes', label: 'Routes' },
  { resource: 'sales_orders', label: 'Sales' },
  { resource: 'purchase_orders', label: 'Suppliers' },
  { resource: 'users', label: 'Users' },
];

const profileSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  email: z.string().email('Invalid email address'),
  phone: z.string().regex(/^[\d\s\-\+\(\)]*$/, 'Invalid phone number').optional().or(z.literal('')),
  designation: z.string().optional(),
  status: z.enum(['Active', 'Deactive']),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

function userToFormValues(u: User | undefined): ProfileFormValues {
  const name = u ? [u.firstName, u.lastName].filter(Boolean).join(' ') || u.userName || '' : '';
  return {
    name: name.trim() || '',
    email: u?.userName ?? '',
    phone: u?.phone ?? '',
    designation: u?.designation ?? '',
    status: (u?.status as 'Active' | 'Deactive') ?? 'Active',
  };
}

function hasPermission(
  permissions: { resource: string; action: string }[],
  resource: string,
  action: string
) {
  return permissions.some((p) => p.resource === resource && p.action === action);
}

function togglePermissionInList(
  permissions: { resource: string; action: string }[],
  resource: string,
  action: string
): { resource: string; action: string }[] {
  const key = `${resource}:${action}`;
  const set = new Set(permissions.map((p) => `${p.resource}:${p.action}`));
  if (set.has(key)) set.delete(key);
  else set.add(key);
  return Array.from(set).map((k) => {
    const [r, a] = k.split(':');
    return { resource: r, action: a };
  });
}

export default function UserDetailPage() {
  const params = useParams();
  const queryClient = useQueryClient();
  const id = Number(params.id);

  const { data: user, isLoading: userLoading } = useQuery({
    queryKey: ['users', id],
    queryFn: () => usersApi.getById(id),
    enabled: !Number.isNaN(id),
  });

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    values: userToFormValues(user),
  });

  const updateProfileMutation = useMutation({
    mutationFn: (values: ProfileFormValues) => {
      const [firstName, ...lastParts] = (values.name || '').trim().split(/\s+/);
      const lastName = lastParts.join(' ') || undefined;
      return usersApi.update(id, {
        firstName: firstName || values.name,
        lastName,
        userName: values.email,
        phone: values.phone || undefined,
        designation: values.designation || undefined,
        status: values.status,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users', id] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
      toast.success('Profile updated');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to update profile'),
  });

  const [permissions, setPermissions] = useState<{ resource: string; action: string }[]>([]);

  useEffect(() => {
    if (user) setPermissions(user.permissions ?? []);
  }, [user?.id, user?.permissions]);

  const savePermissionsMutation = useMutation({
    mutationFn: (perms: { resource: string; action: string }[]) =>
      usersApi.updatePermissions(id, perms),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users', id] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
      toast.success('Permissions saved');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to save permissions'),
  });

  const handleSavePermissions = () => {
    savePermissionsMutation.mutate(permissions);
  };

  const handleTogglePermission = (resource: string, action: string) => {
    setPermissions((prev) => togglePermissionInList(prev, resource, action));
  };

  if (Number.isNaN(id)) {
    return (
      <PageTransition>
        <PageLayout
          title="Invalid User"
          breadcrumbs={[
            { label: 'Admin', href: '/admin' },
            { label: 'Users', href: '/admin/users' },
            { label: 'Detail' },
          ]}
        >
          <p className="text-muted-foreground">Invalid user ID.</p>
        </PageLayout>
      </PageTransition>
    );
  }

  const displayName = user
    ? [user.firstName, user.lastName].filter(Boolean).join(' ') || user.userName
    : '...';

  return (
    <PageTransition>
      <PageLayout
        title={displayName}
        breadcrumbs={[
          { label: 'Admin', href: '/admin' },
          { label: 'Users', href: '/admin/users' },
          { label: displayName },
        ]}
      >
        {userLoading ? (
          <UserDetailSkeleton />
        ) : !user ? (
          <Card className="border-border bg-card">
            <CardContent className="py-12 text-center text-muted-foreground">
              User not found.
            </CardContent>
          </Card>
        ) : (
          <Tabs defaultValue="details" className="space-y-4">
            <TabsList className="bg-muted border border-border rounded-lg p-1">
              <TabsTrigger value="details" className="data-[state=active]:bg-background">
                <UserIcon className="w-4 h-4 mr-2" />
                Basic Details
              </TabsTrigger>
              <TabsTrigger value="permissions" className="data-[state=active]:bg-background">
                <Shield className="w-4 h-4 mr-2" />
                Access Permissions
              </TabsTrigger>
            </TabsList>

            <AnimatePresence mode="wait">
              <TabsContent value="details" className="mt-4">
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                >
                  <Card className="border-border bg-card">
                    <CardHeader>
                      <CardTitle className="text-foreground">Basic Details</CardTitle>
                      <p className="text-sm text-muted-foreground">
                        Edit user profile and click Update Profile to save.
                      </p>
                    </CardHeader>
                    <CardContent>
                      <Form {...form}>
                        <form
                          onSubmit={form.handleSubmit((values) => updateProfileMutation.mutate(values))}
                          className="grid gap-4 max-w-md"
                        >
                          <FormField
                            control={form.control}
                            name="name"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Name</FormLabel>
                                <FormControl>
                                  <Input placeholder="Full name" {...field} />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={form.control}
                            name="email"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Email</FormLabel>
                                <FormControl>
                                  <Input type="email" placeholder="email@example.com" {...field} />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={form.control}
                            name="phone"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Phone</FormLabel>
                                <FormControl>
                                  <Input placeholder="Phone number" {...field} />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={form.control}
                            name="designation"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Designation</FormLabel>
                                <FormControl>
                                  <Input placeholder="Designation" {...field} />
                                </FormControl>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <FormField
                            control={form.control}
                            name="status"
                            render={({ field }) => (
                              <FormItem>
                                <FormLabel>Status</FormLabel>
                                <Select
                                  onValueChange={field.onChange}
                                  value={field.value}
                                >
                                  <FormControl>
                                    <SelectTrigger>
                                      <SelectValue placeholder="Status" />
                                    </SelectTrigger>
                                  </FormControl>
                                  <SelectContent>
                                    <SelectItem value="Active">Active</SelectItem>
                                    <SelectItem value="Deactive">Inactive</SelectItem>
                                  </SelectContent>
                                </Select>
                                <FormMessage />
                              </FormItem>
                            )}
                          />
                          <Button
                            type="submit"
                            disabled={updateProfileMutation.isPending}
                          >
                            {updateProfileMutation.isPending ? 'Updating...' : 'Update Profile'}
                          </Button>
                        </form>
                      </Form>
                    </CardContent>
                  </Card>
                </motion.div>
              </TabsContent>

              <TabsContent value="permissions" className="mt-4">
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                >
                  <Card className="border-border bg-card">
                    <CardHeader>
                      <CardTitle className="text-foreground">Access Permissions (RBAC)</CardTitle>
                      <p className="text-sm text-muted-foreground">
                        Toggle permissions per module. Click Save Permissions when done.
                      </p>
                    </CardHeader>
                    <CardContent>
                      <div className="overflow-x-auto rounded-lg border border-border">
                        <Table>
                          <TableHeader>
                            <TableRow className="border-border hover:bg-transparent">
                              <TableHead className="text-muted-foreground w-[180px]">Module</TableHead>
                              <TableHead className="text-muted-foreground text-center">Create</TableHead>
                              <TableHead className="text-muted-foreground text-center">Read</TableHead>
                              <TableHead className="text-muted-foreground text-center">Update</TableHead>
                              <TableHead className="text-muted-foreground text-center">Delete</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {MODULES.map((mod) => (
                              <TableRow key={mod.resource} className="border-border">
                                <TableCell className="font-medium">{mod.label}</TableCell>
                                {ACTIONS.map((action) => (
                                  <TableCell key={action} className="text-center">
                                    <Switch
                                      checked={hasPermission(permissions, mod.resource, action)}
                                      onCheckedChange={() => handleTogglePermission(mod.resource, action)}
                                    />
                                  </TableCell>
                                ))}
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                      <Button
                        className="mt-4"
                        onClick={handleSavePermissions}
                        disabled={savePermissionsMutation.isPending}
                      >
                        {savePermissionsMutation.isPending ? 'Saving...' : 'Save Permissions'}
                      </Button>
                    </CardContent>
                  </Card>
                </motion.div>
              </TabsContent>
            </AnimatePresence>
          </Tabs>
        )}
      </PageLayout>
    </PageTransition>
  );
}

function UserDetailSkeleton() {
  return (
    <div className="space-y-4">
      <Card className="border-border bg-card">
        <CardHeader>
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-4 w-64 mt-2" />
        </CardHeader>
        <CardContent className="space-y-4 max-w-md">
          <div className="space-y-2">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-10 w-full" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-10 w-full" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-10 w-full" />
          </div>
          <Skeleton className="h-10 w-32" />
        </CardContent>
      </Card>
      <Card className="border-border bg-card">
        <CardHeader>
          <Skeleton className="h-6 w-40" />
          <Skeleton className="h-4 w-72 mt-2" />
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border border-border overflow-hidden">
            <div className="flex gap-4 border-b bg-muted/30 px-4 py-3">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-4 w-16" />
            </div>
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex gap-4 px-4 py-3 items-center border-b last:border-0">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-5 w-10" />
                <Skeleton className="h-5 w-10" />
                <Skeleton className="h-5 w-10" />
                <Skeleton className="h-5 w-10" />
              </div>
            ))}
          </div>
          <Skeleton className="h-10 w-36 mt-4" />
        </CardContent>
      </Card>
    </div>
  );
}
