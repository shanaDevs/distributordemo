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

export interface CustomerSelectOption {
  id: number;
  name: string;
  nic?: string;
  mobile?: string;
  routeId?: number | null;
}

interface CustomerSelectProps {
  customers: CustomerSelectOption[];
  value: number | null | undefined;
  onValueChange: (id: number | null) => void;
  onCustomerSelect?: (customer: CustomerSelectOption) => void;
  placeholder?: string;
  disabled?: boolean;
  isLoading?: boolean;
  className?: string;
}

export function CustomerSelect({
  customers,
  value,
  onValueChange,
  onCustomerSelect,
  placeholder = 'Search customer...',
  disabled = false,
  isLoading = false,
  className,
}: CustomerSelectProps) {
  const [open, setOpen] = React.useState(false);
  const selected = value != null ? customers.find((c) => c.id === value) : null;

  const handleSelect = (customer: CustomerSelectOption | null) => {
    if (customer) {
      onValueChange(customer.id);
      onCustomerSelect?.(customer);
    } else {
      onValueChange(null);
    }
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled || isLoading}
          className={cn(
            'w-full justify-between font-normal border-border bg-background',
            !selected && 'text-muted-foreground',
            className
          )}
        >
          {isLoading ? (
            <span className="text-muted-foreground">Loading...</span>
          ) : selected ? (
            <span className="truncate">{selected.name} {selected.mobile ? `· ${selected.mobile}` : ''}</span>
          ) : (
            placeholder
          )}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] p-0 border-border bg-popover" align="start">
        <Command>
          <CommandInput placeholder="Type to search..." className="border-0 border-b border-border" />
          <CommandList>
            <CommandEmpty>No customer found.</CommandEmpty>
            <CommandGroup>
              <CommandItem
                value=""
                onSelect={() => handleSelect(null)}
                className="cursor-pointer"
              >
                <Check className={cn('mr-2 h-4 w-4', value == null ? 'opacity-100' : 'opacity-0')} />
                No customer
              </CommandItem>
              {customers.map((c) => (
                <CommandItem
                  key={c.id}
                  value={`${c.name} ${c.nic ?? ''} ${c.mobile ?? ''}`}
                  onSelect={() => handleSelect(c)}
                  className="cursor-pointer"
                >
                  <Check className={cn('mr-2 h-4 w-4', value === c.id ? 'opacity-100' : 'opacity-0')} />
                  <div className="flex flex-col">
                    <span>{c.name}</span>
                    {(c.mobile || c.nic) && (
                      <span className="text-xs text-muted-foreground">
                        {[c.mobile, c.nic].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </div>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
