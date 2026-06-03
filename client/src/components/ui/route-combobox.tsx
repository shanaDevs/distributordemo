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

export interface RouteOption {
  id: number;
  name: string;
  customerCount?: number;
}

interface RouteComboboxProps {
  routes: RouteOption[];
  value: number | null | undefined;
  onValueChange: (id: number | null) => void;
  placeholder?: string;
  disabled?: boolean;
  isLoading?: boolean;
  className?: string;
}

export function RouteCombobox({
  routes,
  value,
  onValueChange,
  placeholder = 'Search route...',
  disabled = false,
  isLoading = false,
  className,
}: RouteComboboxProps) {
  const [open, setOpen] = React.useState(false);
  const selected = value != null ? routes.find((r) => r.id === value) : null;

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
            <span className="text-muted-foreground">Loading routes...</span>
          ) : selected ? (
            selected.name
          ) : (
            placeholder
          )}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent 
        className="w-[200px] sm:w-[var(--radix-popover-trigger-width)] p-0 glass border-white/10" 
        align="start"
        sideOffset={6}
      >
        <Command className="bg-transparent">
          <CommandInput placeholder="Type to search routes..." className="border-0 border-b border-border bg-transparent" />
          <CommandList className="max-h-[300px]">
            <CommandEmpty>No route found.</CommandEmpty>
            <CommandGroup>
              <CommandItem
                value=""
                onSelect={() => {
                  onValueChange(null);
                  setOpen(false);
                }}
                className="cursor-pointer hover:bg-white/5 data-[selected=true]:bg-white/10"
              >
                <Check className={cn('mr-2 h-4 w-4', value == null ? 'opacity-100 text-primary' : 'opacity-0')} />
                <span className={cn(value == null && 'font-bold text-primary')}>No route</span>
              </CommandItem>
              {routes.map((route) => (
                <CommandItem
                  key={route.id}
                  value={route.name}
                  onSelect={() => {
                    onValueChange(route.id);
                    setOpen(false);
                  }}
                  className="cursor-pointer hover:bg-white/5 data-[selected=true]:bg-white/10"
                >
                  <Check className={cn('mr-2 h-4 w-4', value === route.id ? 'opacity-100 text-primary' : 'opacity-0')} />
                  <span className={cn(value === route.id && 'font-bold text-primary')}>{route.name}</span>
                  {route.customerCount != null && (
                    <span className="ml-auto text-[10px] bg-muted/30 px-1.5 py-0.5 rounded-full text-muted-foreground">
                      {route.customerCount}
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
