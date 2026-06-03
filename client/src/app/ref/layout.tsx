'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/store';
import { LogOut, User, Home, DollarSign, Sparkles, Users, Package } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { COMPANY } from '@/lib/company';
import { AppLogo } from '@/components/brand/app-logo';

export default function RefLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, user, logout, _hasHydrated } = useAuthStore();

  const isHomeActive = pathname === '/ref';
  const isCustomersActive = pathname.startsWith('/ref/customers') || pathname.startsWith('/ref/customer/');
  const isOrdersActive = pathname.startsWith('/ref/orders');
  const isFinanceActive = pathname.startsWith('/ref/finance');
  const isProfileActive = pathname.startsWith('/ref/profile');

  useEffect(() => {
    if (_hasHydrated && !isAuthenticated) {
      router.replace('/login');
    }
  }, [_hasHydrated, isAuthenticated, router]);

  if (!_hasHydrated || !isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="ref-shell flex min-h-screen flex-col">
      <header className="sticky top-0 z-50 border-b border-border/70 bg-background/80 px-4 h-16 backdrop-blur-xl">
        <div className="mx-auto flex h-full max-w-5xl items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AppLogo size="sm" />
            <div>
              <p className="text-[10px] uppercase tracking-[0.32em] text-muted-foreground">{COMPANY.tagline}</p>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm tracking-tight">{COMPANY.shortLabel}</span>
                <span className="hidden rounded-full border border-border bg-card px-2 py-0.5 text-[10px] font-semibold text-muted-foreground sm:inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  Collections
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <div className="hidden rounded-full border border-border bg-card/70 px-3 py-1.5 text-right sm:block">
              <p className="text-xs font-medium text-foreground">{[user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Ref User'}</p>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Collection Agent</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => logout()}
              className="rounded-full border border-border bg-card/60 text-muted-foreground hover:bg-accent/60 hover:text-foreground"
            >
              <LogOut className="w-5 h-5" />
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-auto pb-24">
        {children}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-border/70 bg-background/85 px-4 py-3 backdrop-blur-2xl">
        <div className="mx-auto flex max-w-lg items-center justify-around rounded-[1.5rem] border border-border bg-card/80 px-1 py-2 shadow-lg">
          <Link href="/ref" className={`flex flex-col items-center gap-1 transition-colors px-2 ${isHomeActive ? 'text-primary' : 'text-muted-foreground/60'}`}>
            <Home className="w-5 h-5" />
            <span className="text-[9px] font-medium">Home</span>
          </Link>
          <Link href="/ref/customers" className={`flex flex-col items-center gap-1 transition-colors px-2 ${isCustomersActive ? 'text-primary' : 'text-muted-foreground/60'}`}>
            <Users className="w-5 h-5" />
            <span className="text-[9px] font-medium">Customers</span>
          </Link>
          <Link href="/ref/orders" className={`flex flex-col items-center gap-1 transition-colors px-2 ${isOrdersActive ? 'text-primary' : 'text-muted-foreground/60'}`}>
            <Package className="w-5 h-5" />
            <span className="text-[9px] font-medium">Orders</span>
          </Link>
          <Link href="/ref/finance" className={`flex flex-col items-center gap-1 transition-colors px-2 ${isFinanceActive ? 'text-primary' : 'text-muted-foreground/60'}`}>
            <DollarSign className="w-5 h-5" />
            <span className="text-[9px] font-medium">Collect</span>
          </Link>
          <Link href="/ref/profile" className={`flex flex-col items-center gap-1 transition-colors px-2 ${isProfileActive ? 'text-primary' : 'text-muted-foreground/60'}`}>
            <User className="w-5 h-5" />
            <span className="text-[9px] font-medium">Profile</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
