/** Philippine Peso — used across leasing rates, tooltips, exports, and reports. */
export const CURRENCY_SYMBOL = '₱';
export const CURRENCY_CODE = 'PHP';

export function formatCurrency(amount: number, options?: { decimals?: number }): string {
  const decimals = options?.decimals ?? 0;
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: CURRENCY_CODE,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount);
}

export function formatCurrencyPerSqm(amount: number): string {
  return `${CURRENCY_SYMBOL}${amount.toLocaleString('en-PH')}/m²`;
}

export function formatCurrencyPerMonth(amount: number): string {
  return `${formatCurrency(amount)}/mo`;
}
