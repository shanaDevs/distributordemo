'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQueryClient, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowLeft, UserPlus, Save, MapPin, Phone, CreditCard, Route, Plus } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { customersApi, routesApi } from '@/lib/api';
import { useAuthStore } from '@/store';
import { toast } from 'sonner';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';

interface CustomerFormValues {
  name: string;
  nic?: string;
  mobile?: string;
  address?: string;
  routeId: number;
}

export default function NewCustomerPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const [createRouteDialogOpen, setCreateRouteDialogOpen] = useState(false);
  const [newRouteName, setNewRouteName] = useState('');
  const [newRouteDescription, setNewRouteDescription] = useState('');
  
  const { register, handleSubmit, formState: { errors }, setValue, watch } = useForm<CustomerFormValues>();
  const selectedRouteId = watch('routeId');

  const { data: routes = [] } = useQuery({
    queryKey: ['routes', 'list'],
    queryFn: () => routesApi.list(),
  });

  const createMutation = useMutation({
    mutationFn: (payload: any) => 
      customersApi.create(payload),
    onSuccess: (newCustomer) => {
      queryClient.invalidateQueries({ queryKey: ['ref-customers'] });
      toast.success('Customer added successfully!');
      router.push('/ref/customers');
    },
    onError: (e: any) => toast.error(e.message || 'Failed to create customer'),
  });

  const createRouteMutation = useMutation({
    mutationFn: (data: { name: string; description?: string }) => routesApi.create(data),
    onSuccess: (newRoute) => {
      queryClient.invalidateQueries({ queryKey: ['routes', 'list'] });
      toast.success('Route created successfully!');
      setValue('routeId', newRoute.id);
      setCreateRouteDialogOpen(false);
      setNewRouteName('');
      setNewRouteDescription('');
    },
    onError: (e: any) => toast.error(e.message || 'Failed to create route'),
  });

  const onSubmit = (data: CustomerFormValues) => {
    const currentRefId = user?.refId ?? user?.ref?.id;
    
    if (!currentRefId) {
      toast.error('Agent ID not found. Please log in again.');
      return;
    }

    if (!data.routeId) {
      toast.error('Please select a route');
      return;
    }

    createMutation.mutate({ 
      ...data, 
      refId: currentRefId 
    });
  };

  const handleCreateRoute = () => {
    const name = newRouteName.trim();
    if (!name) {
      toast.error('Route name is required');
      return;
    }
    createRouteMutation.mutate({ name, description: newRouteDescription.trim() || undefined });
  };

  return (
    <div className="mx-auto max-w-md space-y-6 px-4 py-4">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" onClick={() => router.back()} className="rounded-full border border-border bg-card/60 hover:bg-accent/60">
          <ArrowLeft className="w-5 h-5" />
        </Button>
        <div>
          <p className="text-[10px] uppercase tracking-[0.32em] text-muted-foreground">Create flow</p>
          <h1 className="text-xl font-bold text-foreground">New Customer</h1>
        </div>
      </div>

      <motion.form 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        onSubmit={handleSubmit(onSubmit)} 
        className="ref-card space-y-5 p-6"
      >
        <div className="space-y-2">
          <Label className="ml-1 text-xs font-bold uppercase tracking-[0.28em] text-muted-foreground">Full Name *</Label>
          <div className="relative">
            <UserPlus className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/60" />
            <Input 
              {...register('name', { required: 'Name is required' })}
              placeholder="Enter customer name"
              className="ref-input pl-11"
            />
          </div>
          {errors.name && <p className="text-xs text-red-500 ml-1">{errors.name.message}</p>}
        </div>

        <div className="space-y-2">
          <Label className="ml-1 text-xs font-bold uppercase tracking-[0.28em] text-muted-foreground">Mobile Number</Label>
          <div className="relative">
            <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/60" />
            <Input 
              {...register('mobile')}
              placeholder="e.g. 0771234567 (optional)"
              className="ref-input pl-11"
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label className="ml-1 text-xs font-bold uppercase tracking-[0.28em] text-muted-foreground">NIC (Optional)</Label>
          <div className="relative">
            <CreditCard className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/60" />
            <Input 
              {...register('nic')}
              placeholder="Enter NIC number"
              className="ref-input pl-11"
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label className="ml-1 text-xs font-bold uppercase tracking-[0.28em] text-muted-foreground">Route / Area *</Label>
          <div className="flex gap-2 items-end">
            <div className="relative flex-1">
              <Route className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/60" />
              <Select 
                value={selectedRouteId ? String(selectedRouteId) : ''} 
                onValueChange={(v) => setValue('routeId', Number(v))}
              >
                <SelectTrigger className="ref-input pl-11">
                  <SelectValue placeholder="Select Route" />
                </SelectTrigger>
                <SelectContent className="rounded-2xl border-border bg-popover">
                  {routes.map(r => (
                    <SelectItem key={r.id} value={String(r.id)} className="rounded-xl">{r.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button
              type="button"
              size="icon"
              variant="outline"
              className="rounded-lg border-border hover:bg-accent"
              onClick={() => setCreateRouteDialogOpen(true)}
              title="Add new route"
            >
              <Plus className="w-4 h-4" />
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          <Label className="ml-1 text-xs font-bold uppercase tracking-[0.28em] text-muted-foreground">Address (Optional)</Label>
          <div className="relative">
            <MapPin className="absolute left-4 top-4 w-4 h-4 text-muted-foreground/60" />
            <textarea 
              {...register('address')}
              placeholder="Enter customer address"
              className="w-full min-h-[100px] rounded-2xl border border-border bg-background/80 pl-11 pr-4 py-3 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/50"
            />
          </div>
        </div>

        <Button 
          type="submit" 
          disabled={createMutation.isPending}
          className="mt-4 h-14 w-full rounded-2xl bg-primary font-bold text-lg text-primary-foreground shadow-lg shadow-primary/20 hover:bg-primary/90 group"
        >
          {createMutation.isPending ? 'Saving...' : (
            <>
              Register Customer
              <Save className="w-5 h-5 ml-2 transform group-hover:scale-110 transition-transform" />
            </>
          )}
        </Button>
      </motion.form>

      {/* Create Route Dialog */}
      <Dialog open={createRouteDialogOpen} onOpenChange={setCreateRouteDialogOpen}>
        <DialogContent className="sm:max-w-md border-border bg-background">
          <DialogHeader>
            <DialogTitle className="text-foreground">Create New Route</DialogTitle>
            <DialogDescription>
              Add a new route/area for customers.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="route-name" className="text-foreground">Route Name *</Label>
              <Input
                id="route-name"
                placeholder="e.g. North Zone"
                value={newRouteName}
                onChange={(e) => setNewRouteName(e.target.value)}
                className="border-border bg-background"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="route-description" className="text-foreground">Description (Optional)</Label>
              <Input
                id="route-description"
                placeholder="e.g. Northern region coverage"
                value={newRouteDescription}
                onChange={(e) => setNewRouteDescription(e.target.value)}
                className="border-border bg-background"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateRouteDialogOpen(false)}
            >
              Cancel
            </Button>
            <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
              <Button
                type="button"
                onClick={handleCreateRoute}
                disabled={createRouteMutation.isPending}
              >
                {createRouteMutation.isPending ? 'Creating...' : 'Create Route'}
              </Button>
            </motion.div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
