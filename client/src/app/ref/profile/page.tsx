'use client';

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/store';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import Link from 'next/link';
import { refsApi } from '@/lib/api';
import { toast } from 'sonner';

export default function RefProfilePage() {
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const refId = user?.refId ?? user?.ref?.id ?? null;
  const fullName = useMemo(() => [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Ref User', [user?.firstName, user?.lastName]);
  const [form, setForm] = useState({
    name: '',
    mobile: '',
    email: '',
    address: '',
    notes: '',
  });

  const { data: ref } = useQuery({
    queryKey: ['ref-profile', refId],
    queryFn: () => refsApi.getById(refId as number),
    enabled: refId != null,
  });

  useEffect(() => {
    if (!ref) return;
    setForm({
      name: ref.name || '',
      mobile: ref.mobile || '',
      email: ref.email || '',
      address: ref.address || '',
      notes: ref.notes || '',
    });
  }, [ref]);

  const updateMutation = useMutation({
    mutationFn: () => refsApi.update(refId as number, form),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['ref-profile', refId] });
      await queryClient.invalidateQueries({ queryKey: ['refs'] });
      toast.success('Profile updated');
    },
    onError: (e: any) => toast.error(e.message || 'Failed to update profile'),
  });

  return (
    <div className="mx-auto max-w-md space-y-5 px-4 py-4 pb-28">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[10px] uppercase tracking-[0.32em] text-muted-foreground">Account</p>
          <h1 className="text-2xl font-bold text-foreground">Profile</h1>
          <p className="text-sm text-muted-foreground">Edit your ref account details.</p>
        </div>
        <Button variant="ghost" asChild className="rounded-full border border-border bg-card/60 hover:bg-accent/60">
          <Link href="/ref">Home</Link>
        </Button>
      </div>

      <Card className="ref-card p-5 space-y-4">
        <div>
          <p className="text-lg font-bold text-foreground">{fullName}</p>
          <p className="text-sm text-muted-foreground">{user?.role?.displayName || user?.role?.name || 'Ref user'}</p>
        </div>

        {/* Warehouse Info */}
        {ref?.warehouse && (
          <div className="rounded-2xl border border-primary/20 bg-primary/10 p-3">
            <p className="mb-1 text-xs uppercase tracking-[0.28em] text-primary/70">Assigned Provisioning Hub</p>
            <p className="font-bold text-foreground">{ref.warehouse.name}</p>
            <p className="text-xs text-muted-foreground">{ref.warehouse.code}</p>
          </div>
        )}

        <div className="space-y-3">
          <div>
            <label className="mb-2 block text-xs uppercase tracking-[0.28em] text-muted-foreground">Ref Name</label>
            <Input value={form.name} onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))} className="ref-input" />
          </div>
          <div>
            <label className="mb-2 block text-xs uppercase tracking-[0.28em] text-muted-foreground">Mobile</label>
            <Input value={form.mobile} onChange={(e) => setForm((prev) => ({ ...prev, mobile: e.target.value }))} className="ref-input" />
          </div>
          <div>
            <label className="mb-2 block text-xs uppercase tracking-[0.28em] text-muted-foreground">Email</label>
            <Input value={form.email} onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))} className="ref-input" />
          </div>
          <div>
            <label className="mb-2 block text-xs uppercase tracking-[0.28em] text-muted-foreground">Address</label>
            <Textarea value={form.address} onChange={(e) => setForm((prev) => ({ ...prev, address: e.target.value }))} className="min-h-24 rounded-2xl border-border bg-background/80" />
          </div>
          <div>
            <label className="mb-2 block text-xs uppercase tracking-[0.28em] text-muted-foreground">Notes</label>
            <Textarea value={form.notes} onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))} className="min-h-24 rounded-2xl border-border bg-background/80" />
          </div>
          <Button
            onClick={() => updateMutation.mutate()}
            disabled={!refId || updateMutation.isPending}
            className="h-14 w-full rounded-2xl bg-primary font-bold text-primary-foreground shadow-lg shadow-primary/20 hover:bg-primary/90"
          >
            {updateMutation.isPending ? 'Saving...' : 'Save Profile'}
          </Button>
        </div>
      </Card>
    </div>
  );
}