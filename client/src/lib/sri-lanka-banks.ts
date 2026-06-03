/** Licensed commercial & specialized banks in Sri Lanka (CBSL). */
export const SRI_LANKA_BANKS = [
  'Amana Bank PLC',
  'Bank of Ceylon',
  'Cargills Bank Limited',
  'Citibank, N.A.',
  'Commercial Bank of Ceylon PLC',
  'Deutsche Bank AG',
  'DFCC Bank PLC',
  'Habib Bank Limited',
  'Hatton National Bank PLC',
  'HSBC',
  'Indian Bank',
  'Indian Overseas Bank',
  'MCB Bank Limited',
  'National Development Bank PLC',
  'National Savings Bank',
  'Nations Trust Bank PLC',
  'Pan Asia Banking Corporation PLC',
  "People's Bank",
  'Public Bank Berhad',
  'Regional Development Bank',
  'Sampath Bank PLC',
  'Sanasa Development Bank',
  'Seylan Bank PLC',
  'Standard Chartered Bank',
  'State Bank of India',
  'Union Bank of Colombo PLC',
] as const;

/** Common online / digital payment platforms in Sri Lanka. */
export const SRI_LANKA_ONLINE_PLATFORMS = [
  'Dialog eZ Cash',
  'FriMi',
  'Genie Digital Wallet',
  'iPay',
  'LankaPay',
  'Mobitel mCash',
  'PayHere',
] as const;

export type SriLankaBank = (typeof SRI_LANKA_BANKS)[number];
export type SriLankaOnlinePlatform = (typeof SRI_LANKA_ONLINE_PLATFORMS)[number];

export function getBankSelectOptions(includeOnlinePlatforms = false): string[] {
  const options = includeOnlinePlatforms
    ? [...SRI_LANKA_BANKS, ...SRI_LANKA_ONLINE_PLATFORMS]
    : [...SRI_LANKA_BANKS];
  return options.sort((a, b) => a.localeCompare(b));
}

export function resolveBankSelectOptions(value: string, includeOnlinePlatforms = false): string[] {
  const base = getBankSelectOptions(includeOnlinePlatforms);
  const trimmed = value?.trim();
  if (trimmed && !base.includes(trimmed)) {
    return [trimmed, ...base];
  }
  return base;
}
