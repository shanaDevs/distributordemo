'use client';

import Image from 'next/image';
import { cn } from '@/lib/utils';

type AppLogoProps = {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  className?: string;
  collapsed?: boolean;
};

const SIZES = {
  sm: { box: 32, img: 32 },
  md: { box: 40, img: 40 },
  lg: { box: 56, img: 56 },
} as const;

export function AppLogo({ size = 'md', showWordmark = false, className, collapsed }: AppLogoProps) {
  const dim = SIZES[size];

  return (
    <div className={cn('flex items-center gap-3', collapsed && 'justify-center', className)}>
      <div
        className={cn(
          'relative flex shrink-0 items-center justify-center overflow-hidden rounded-2xl shadow-lg shadow-primary/25 ring-1 ring-white/10',
        )}
        style={{ width: dim.box, height: dim.box }}
      >
        <Image
          src="/logo.svg"
          alt="SMART"
          width={dim.img}
          height={dim.img}
          className="h-full w-full object-cover"
          priority
        />
      </div>
      {showWordmark && !collapsed && (
        <div className="min-w-0">
          <p className="truncate text-xs font-bold leading-tight text-sidebar-foreground">SMART</p>
          <p className="text-[10px] font-bold uppercase tracking-widest text-primary">Lanwa Cement</p>
        </div>
      )}
    </div>
  );
}
