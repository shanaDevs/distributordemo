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
import type { SupplierItem } from '@/lib/api/suppliers';

export interface SupplierComboboxProps {
  suppliers: SupplierItem[];
  value: number | null | undefined;
  onValueChange: (id: number | null) => void;
  placeholder?: string;
  disabled?: boolean;
  isLoading?: boolean;
  className?: string;
  allowNone?: boolean;
}

export function SupplierCombobox({
  suppliers,
  value,
  onValueChange,
  placeholder = 'Search supplier...',
  disabled = false,
  isLoading = false,
  className,
  allowNone = true,
}: SupplierComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const selected = value != null ? suppliers.find((s) => s.id === value) : null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled || isLoading}
          className={cn(
            'w-full justify-between font-normal border-border bg-background text-foreground',
            !selected && 'text-muted-foreground',
            className
          )}
        >
          {isLoading ? (
            <span className="text-muted-foreground">Loading suppliers...</span>
          ) : selected ? (
            <span className="truncate">{selected.name}</span>
          ) : (
            placeholder
          )}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0 bg-popover text-popover-foreground border-border" align="start">
        <Command className="bg-popover">
          <CommandInput placeholder="Type to search..." className="border-0 border-b border-border placeholder:text-muted-foreground" />
          <CommandList>
            <CommandEmpty>No supplier found.</CommandEmpty>
            <CommandGroup>
              {allowNone && (
                <CommandItem
                  value=""
                  onSelect={() => {
                    onValueChange(null);
                    setOpen(false);
                  }}
                  className="text-foreground"
                >
                  <Check className={cn('mr-2 h-4 w-4', value == null ? 'opacity-100' : 'opacity-0')} />
                  None
                </CommandItem>
              )}
              {suppliers.map((s) => (
                <CommandItem
                  key={s.id}
                  value={[s.name, s.category ?? ''].filter(Boolean).join(' ')}
                  onSelect={() => {
                    onValueChange(s.id);
                    setOpen(false);
                  }}
                  className="text-foreground"
                >
                  <Check className={cn('mr-2 h-4 w-4', value === s.id ? 'opacity-100' : 'opacity-0')} />
                  <span className="truncate">{s.name}</span>
                  {s.category && (
                    <span className="ml-auto text-xs text-muted-foreground truncate max-w-[120px]">
                      {s.category}
                    </span>
                  )}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
