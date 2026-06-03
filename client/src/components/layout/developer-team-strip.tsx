'use client';

import Image from 'next/image';
import { DEVELOPER_TEAM } from '@/lib/developer-team';
import { COMPANY } from '@/lib/company';
import { cn } from '@/lib/utils';

const year = new Date().getFullYear();
const { logos, website, name } = DEVELOPER_TEAM;

function DartCodesLogoStack({ className }: { className?: string }) {
  return (
    <div className={cn('flex flex-col items-center gap-1.5', className)}>
      <Image
        src={logos.light.icon}
        alt=""
        width={44}
        height={44}
        className="h-10 w-10 object-contain dark:hidden"
      />
      <Image
        src={logos.dark.icon}
        alt=""
        width={44}
        height={44}
        className="h-10 w-10 object-contain hidden dark:block"
      />
      <Image
        src={logos.light.text}
        alt={name}
        width={140}
        height={32}
        className="h-7 w-auto max-w-[8.5rem] object-contain object-center dark:hidden"
      />
      <Image
        src={logos.dark.text}
        alt={name}
        width={140}
        height={32}
        className="h-7 w-auto max-w-[8.5rem] object-contain object-center hidden dark:block"
      />
    </div>
  );
}

/** Page footer: copyright left, DartCodes logo at end (right). */
export function DeveloperTeamFooter({ className }: { className?: string }) {
  return (
    <footer
      className={cn(
        'mt-8 pt-5 border-t border-border/50 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <div className="space-y-1 text-xs text-muted-foreground min-w-0">
        <p>
          © {year} {COMPANY.legalName}. All rights reserved.
        </p>
        <p>
          Powered by{' '}
          <a
            href={website}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-emerald-500 hover:text-emerald-400 transition-colors"
          >
            {name}
          </a>
          .
        </p>
      </div>

      <a
        href={website}
        target="_blank"
        rel="noopener noreferrer"
        className="shrink-0 rounded-lg p-2 hover:bg-muted/30 transition-colors self-end sm:self-center"
        aria-label={`Visit ${name}`}
      >
        <DartCodesLogoStack />
      </a>
    </footer>
  );
}
