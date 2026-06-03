'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Eye, EyeOff, ArrowRight, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuthStore } from '@/store';
import { getLandingPath } from '@/lib/auth/redirect';
import { toast } from 'sonner';
import { COMPANY } from '@/lib/company';
import { AppLogo } from '@/components/brand/app-logo';

export default function LoginPage() {
  const router = useRouter();
  const { login, isLoading } = useAuthStore();
  const [showPassword, setShowPassword] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [unverified, setUnverified] = useState(false);

  const handleRedirect = () => {
    const { user: loggedInUser } = useAuthStore.getState();
    const landingPath = getLandingPath(loggedInUser);
    toast.success(landingPath === '/ref' ? 'Welcome back! Redirecting to Ref portal...' : 'Welcome back! Redirecting to dashboard...');
    router.push(landingPath);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setUnverified(false);
    if (!identifier.trim() || !password.trim()) {
      setError('Please enter your email and password.');
      return;
    }
    try {
      await login({ identifier: identifier.trim(), password });
      handleRedirect();
    } catch (err: unknown) {
      const data = (err as { response?: { data?: { message?: string; requiresVerification?: boolean } } })?.response?.data;
      if (data?.requiresVerification) {
        setUnverified(true);
        setError('Please verify your email before signing in.');
        return;
      }
      setError(data?.message || (err instanceof Error ? err.message : 'Invalid credentials. Please try again.'));
    }
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgba(123,97,255,0.2)_0%,transparent_60%)]" />
        <motion.div
          animate={{ scale: [1, 1.2, 1], opacity: [0.4, 0.6, 0.4] }}
          transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-40 -right-40 w-96 h-96 rounded-full bg-primary/25 blur-3xl"
        />
        <motion.div
          animate={{ scale: [1.2, 1, 1.2], opacity: [0.3, 0.5, 0.3] }}
          transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -bottom-40 -left-40 w-96 h-96 rounded-full blur-3xl"
          style={{ background: 'rgba(255, 75, 145, 0.15)' }}
        />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 30, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: 'easeOut' }}
        className="w-full max-w-md relative z-10"
      >
        <div className="text-center mb-10">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.2, type: 'spring', stiffness: 200 }}
            className="inline-flex mb-6"
          >
            <AppLogo size="lg" />
          </motion.div>
          <h1 className="text-2xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-foreground via-primary to-[#ff4b91] tracking-tight leading-tight">
            {COMPANY.name}
          </h1>
          <p className="text-primary font-semibold tracking-widest uppercase text-xs mt-2">{COMPANY.tagline}</p>
          <p className="text-muted-foreground text-[10px] mt-2 leading-relaxed">{COMPANY.address}<br />{COMPANY.phones}</p>
        </div>

        <div className="bg-card/80 backdrop-blur-2xl border border-border rounded-[1.25rem] shadow-2xl overflow-hidden relative dark:border-white/10">
          <div className="absolute inset-0 bg-gradient-to-br from-white/5 to-transparent opacity-50" />
          
          <div className="px-8 pt-8 pb-6 border-b border-border relative z-10">
            <h2 className="text-2xl font-bold text-foreground">Sign In</h2>
            <p className="text-muted-foreground text-sm mt-1">Authenticate to access your dashboard.</p>
          </div>

          <form onSubmit={onSubmit} className="px-8 py-6 space-y-6 relative z-10">
            <div className="space-y-2">
              <Label htmlFor="identifier" className="text-foreground/90 text-sm font-medium">
                Email
              </Label>
              <div className="relative group">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                <Input
                  id="identifier"
                  type="email"
                  placeholder="name@company.com"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  autoComplete="email"
                  className="pl-11 h-12 text-foreground"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password" className="text-foreground/90 text-sm font-medium">
                  Password
                </Label>
                <a href="#" className="text-xs text-primary hover:text-foreground transition-colors">Forgot password?</a>
              </div>
              <div className="relative group">
                <Input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="pl-4 h-12 pr-12 text-foreground"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {unverified && (
              <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-3 text-amber-300 text-sm flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0" />
                Please verify your email address before signing in.
              </motion.div>
            )}

            {error && (
              <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-red-400 text-sm flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-red-400 flex-shrink-0" />
                {error}
              </motion.div>
            )}

            <Button
              type="submit"
              disabled={isLoading}
              className="w-full h-12 bg-primary hover:bg-primary/90 text-white font-semibold rounded-xl shadow-[0_0_20px_rgba(var(--primary),0.2)] transition-all duration-200 mt-4 group"
            >
              {isLoading ? (
                <span className="w-5 h-5 border-2 border-white/50 border-t-white rounded-full animate-spin inline-block" />
              ) : (
                <>
                  Continue Securely
                  <ArrowRight className="ml-2 w-4 h-4 inline-block transform group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </Button>
          </form>
        </div>

        <p className="text-center text-muted-foreground/60 text-xs mt-8 font-medium tracking-wide">© 2026 {COMPANY.name}. All rights reserved.</p>
      </motion.div>
    </div>
  );
}
