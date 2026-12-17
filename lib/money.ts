/** ₦8,789.10 - always two decimals, grouped thousands. */
export function formatNaira(n: number | null | undefined): string {
  const v = Number(n);
  return `₦${(Number.isFinite(v) ? v : 0).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
