'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { PageLayout } from '@/components/layout/page-layout';
import { PageTransition } from '@/components/motion';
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
import { stockApi } from '@/lib/api';
import { useCan } from '@/hooks/useCan';
import { toast } from 'sonner';

export default function SettingsPage() {
  const queryClient = useQueryClient();
  const canClearStock = useCan('stock', 'delete');
  const [clearDialogOpen, setClearDialogOpen] = useState(false);

  const clearMutation = useMutation({
    mutationFn: () => stockApi.clear(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['stock'] });
      queryClient.invalidateQueries({ queryKey: ['grn'] });
      queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
      setClearDialogOpen(false);
      toast.success('All stock has been cleared');
    },
    onError: (e: Error) => {
      toast.error(e.message || 'Failed to clear stock');
    },
  });

  return (
    <PageTransition>
      <PageLayout
        title="Settings"
        breadcrumbs={[{ label: 'Admin', href: '/admin' }, { label: 'Settings' }]}
      >
        <Card className="border-border bg-card border-destructive/30">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Trash2 className="w-5 h-5 text-destructive" />
              Clear all stock
            </CardTitle>
            <CardDescription>
              Zero warehouse stock, clear the stock ledger, and remove all stock transactions.
              This cannot be undone. Use only for dev/test or full reset.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {canClearStock ? (
              <Button
                variant="destructive"
                onClick={() => setClearDialogOpen(true)}
                disabled={clearMutation.isPending}
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Clear all stock
              </Button>
            ) : (
              <p className="text-sm text-muted-foreground">You need stock delete permission to clear stock.</p>
            )}
          </CardContent>
        </Card>

        <AlertDialog open={clearDialogOpen} onOpenChange={setClearDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Clear all stock?</AlertDialogTitle>
              <AlertDialogDescription>
                This will set all warehouse quantities to zero, delete all stock ledger entries, and remove all stock transactions. Available stock on sales orders will show zero. This action cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => clearMutation.mutate()}
              >
                {clearMutation.isPending ? 'Clearing…' : 'Clear all stock'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </PageLayout>
    </PageTransition>
  );
}
