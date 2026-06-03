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

export interface CustomerOption {
  id: number;
  name: string;
  nic?: string;
  mobile?: string;
}

interface CustomerComboboxProps {
  customers: CustomerOption[];
  onSelect: (customerId: number) => void;
  placeholder?: string;
  disabled?: boolean;
  isLoading?: boolean;
  className?: string;
  triggerLabel?: string;
}

export function CustomerCombobox({
  customers,
  onSelect,
  placeholder = 'Search customers...',
  disabled = false,
  isLoading = false,
  className,
  triggerLabel = 'Add Customer to Route',
}: CustomerComboboxProps) {
  const [open, setOpen] = React.useState(false);

  const handleSelect = (customerId: number) => {
    onSelect(customerId);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="default"
          disabled={disabled || isLoading}
          className={cn(className)}
        >
          {triggerLabel}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-[var(--radix-popover-trigger-width)] p-0 border-border bg-popover"
        align="start"
      >
        <Command>
          <CommandInput placeholder={placeholder} className="border-0 border-b border-border" />
          <CommandList>
            <CommandEmpty>No customer found.</CommandEmpty>
            <CommandGroup>
              {customers.map((c) => (
                <CommandItem
                  key={c.id}
                  value={`${c.name} ${c.nic ?? ''} ${c.mobile ?? ''}`}
                  onSelect={() => handleSelect(c.id)}
                  className="cursor-pointer"
                >
                  <Check className="mr-2 h-4 w-4 opacity-0" />
                  <div className="flex flex-col gap-0.5">
                    <span className="font-medium">{c.name}</span>
                    {(c.nic || c.mobile) && (
                      <span className="text-xs text-muted-foreground">
                        {[c.nic, c.mobile].filter(Boolean).join(' · ')}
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
