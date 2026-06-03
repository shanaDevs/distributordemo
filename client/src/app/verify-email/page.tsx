'use client';

export const dynamic = 'force-dynamic';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { CheckCircle2, XCircle, Loader2, ArrowRight, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { authApi } from '@/lib/api';
import { toast } from 'sonner';

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [status, setStatus] = useState<'loading' | 'success' | 'error' | 'manual-input'>('loading');
  const [message, setMessage] = useState('Verifying your email address...');
  const [isResending, setIsResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [manualOTP, setManualOTP] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);

  const email = searchParams.get('email');
  const otp = searchParams.get('otp');

  // Cooldown timer effect
  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => setResendCooldown(resendCooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCooldown]);

  const handleResendOTP = async () => {
    if (!email) {
      toast.error('Email not found');
      return;
    }

    setIsResending(true);
    try {
      await authApi.resendOTP(email);
      toast.success('Verification email sent! Check your inbox.');
      setResendCooldown(60); // 60 second cooldown
      setMessage('A new verification code has been sent to your email. Please check your inbox and spam folder.');
    } catch (error: any) {
      const errorMsg = error.response?.data?.message || 'Failed to resend verification email';
      toast.error(errorMsg);
      setMessage(errorMsg);
    } finally {
      setIsResending(false);
    }
  };

  const handleManualVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!manualOTP.trim()) {
      toast.error('Please enter the verification code');
      return;
    }

    if (!email) {
      toast.error('Email not found');
      return;
    }

    setIsVerifying(true);
    try {
      await authApi.verifyEmail({ email, otp: manualOTP });
      setStatus('success');
      setMessage('Your email has been verified successfully! Redirecting you to login in 3 seconds...');
      toast.success('Verification successful!');
      
      // Automatic redirection
      setTimeout(() => {
        router.push('/login');
      }, 3000);
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Invalid verification code');
    } finally {
      setIsVerifying(false);
    }
  };

  useEffect(() => {
    if (!email || !otp || email === 'undefined' || otp === 'undefined') {
      setStatus('manual-input');
      setMessage('Enter the verification code sent to your email');
      return;
    }

    const verify = async () => {
      try {
        await authApi.verifyEmail({ email, otp });
        setStatus('success');
        setMessage('Your email has been verified successfully! Redirecting you to login in 3 seconds...');
        toast.success('Verification successful!');
        
        // Automatic redirection
        setTimeout(() => {
          router.push('/login');
        }, 3000);
      } catch (error: any) {
        setStatus('manual-input');
        setMessage('Automatic verification failed. Please enter your code manually:');
        toast.error('Verification failed');
      }
    };

    verify();
  }, [email, otp]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-md bg-card/80 border border-border rounded-[1.25rem] p-8 backdrop-blur-xl shadow-2xl dark:border-white/10"
      >
        <div className="flex justify-center mb-6">
          {status === 'loading' && (
            <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center border border-primary/20">
              <Loader2 className="w-10 h-10 text-primary animate-spin" />
            </div>
          )}
          {status === 'success' && (
            <div className="w-20 h-20 rounded-full bg-green-500/10 flex items-center justify-center border border-green-500/20">
              <CheckCircle2 className="w-10 h-10 text-green-500" />
            </div>
          )}
          {status === 'manual-input' && (
            <div className="w-20 h-20 rounded-full bg-blue-500/10 flex items-center justify-center border border-blue-500/20">
              <Mail className="w-10 h-10 text-blue-500" />
            </div>
          )}
          {status === 'error' && (
            <div className="w-20 h-20 rounded-full bg-red-500/10 flex items-center justify-center border border-red-500/20">
              <XCircle className="w-10 h-10 text-red-500" />
            </div>
          )}
        </div>

        <h1 className="text-2xl font-bold mb-3 text-center">
          {status === 'loading' ? 'Verifying...' : status === 'success' ? 'Verification Success' : 'Email Verification'}
        </h1>
        <p className="text-muted-foreground mb-6 leading-relaxed text-center">
          {message}
        </p>

        {status === 'manual-input' && (
          <form onSubmit={handleManualVerify} className="mb-6">
            <div className="mb-4">
              <input
                type="text"
                placeholder="Enter 6-digit code"
                value={manualOTP}
                onChange={(e) => setManualOTP(e.target.value.replace(/\D/g, '').slice(0, 6))}
                maxLength={6}
                className="w-full h-12 bg-white/10 border border-white/20 rounded-xl px-4 text-white text-center text-2xl tracking-widest placeholder-white/40 focus:outline-none focus:border-primary/50 focus:bg-white/15 transition"
                autoFocus
              />
            </div>
            <Button
              type="submit"
              disabled={isVerifying || manualOTP.length !== 6}
              className="w-full h-12 rounded-xl bg-primary hover:bg-primary/90 text-white font-bold disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              {isVerifying ? 'Verifying...' : 'Verify Code'}
            </Button>
          </form>
        )}

        {status !== 'loading' && status !== 'manual-input' && (
          <div className="flex flex-col gap-3">
            <Button 
              onClick={() => router.push('/login')}
              className="w-full h-14 rounded-2xl bg-primary hover:bg-primary/90 text-white font-bold text-lg group"
            >
              Go to Login
              <ArrowRight className="w-5 h-5 ml-2 transform group-hover:translate-x-1 transition-transform" />
            </Button>

            {status === 'error' && (
              <Button 
                onClick={handleResendOTP}
                disabled={isResending || resendCooldown > 0}
                className="w-full h-14 rounded-2xl bg-secondary hover:bg-secondary/80 text-secondary-foreground font-bold text-lg border border-border group disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Mail className="w-5 h-5 mr-2" />
                {isResending 
                  ? 'Sending...' 
                  : resendCooldown > 0 
                  ? `Resend in ${resendCooldown}s` 
                  : 'Resend Verification Email'}
              </Button>
            )}
          </div>
        )}

        {status === 'manual-input' && (
          <div className="flex flex-col gap-2">
            <Button 
              onClick={handleResendOTP}
              disabled={isResending || resendCooldown > 0}
              variant="outline"
              className="w-full h-12 rounded-xl bg-secondary hover:bg-secondary/80 text-secondary-foreground font-bold border border-border disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              {isResending 
                ? 'Sending...' 
                : resendCooldown > 0 
                ? `Resend in ${resendCooldown}s` 
                : 'Resend Code'}
            </Button>
            <Button 
              onClick={() => router.push('/login')}
              variant="ghost"
              className="w-full h-12 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition"
            >
              Back to Login
            </Button>
          </div>
        )}
      </motion.div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Loader2 className="w-10 h-10 text-primary animate-spin" />
      </div>
    }>
      <VerifyEmailContent />
    </Suspense>
  );
}
