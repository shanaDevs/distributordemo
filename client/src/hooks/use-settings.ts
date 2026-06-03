'use client';

import { formatAmount } from '@/lib/format-amount';

export interface AppSettings {
  currency_symbol?: string;
  currency_code?: string;
  [key: string]: unknown;
}

const defaultSettings: AppSettings = {
  currency_symbol: '',
  currency_code: 'LKR',
};

export function useSettings(): {
  settings: AppSettings | null;
  formatPrice: (amount: number | string) => string;
} {
  const settings: AppSettings | null = defaultSettings;
  const formatPrice = (amount: number | string): string => formatAmount(amount);
  return { settings, formatPrice };
}
