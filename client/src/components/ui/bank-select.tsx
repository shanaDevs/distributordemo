'use client';

import * as React from 'react';
import { Check, ChevronsUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { getBankSelectOptions, resolveBankSelectOptions } from '@/lib/sri-lanka-banks';

interface BankSelectProps {
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  /** Include digital wallets / online platforms (for ONLINE payment type). */
  includeOnlinePlatforms?: boolean;
  id?: string;
}

export function BankSelect({
  value,
  onValueChange,
  placeholder = 'Search bank...',
  disabled = false,
  className,
  includeOnlinePlatforms = false,
  id,
}: BankSelectProps) {
  const [open, setOpen] = React.useState(false);
  const options = React.useMemo(
    () => resolveBankSelectOptions(value, includeOnlinePlatforms),
    [value, includeOnlinePlatforms],
  );

  const handleSelect = (bank: string) => {
    onValueChange(bank);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn(
            'w-full justify-between font-normal border-border bg-background h-10 rounded-xl',
            !value && 'text-muted-foreground',
            className,
          )}
        >
          <span className="truncate">{value || placeholder}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0 border-border bg-popover" align="start">
        <Command>
          <CommandInput placeholder="Type to search bank..." className="border-0 border-b border-border" />
          <CommandList className="max-h-64">
            <CommandEmpty>No bank found.</CommandEmpty>
            <CommandGroup>
              {options.map((bank) => (
                <CommandItem
                  key={bank}
                  value={bank}
                  onSelect={() => handleSelect(bank)}
                  className="cursor-pointer"
                >
                  <Check className={cn('mr-2 h-4 w-4 shrink-0', value === bank ? 'opacity-100' : 'opacity-0')} />
                  <span className="truncate">{bank}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/** All bank names for read-only display / validation helpers. */
export { getBankSelectOptions };
