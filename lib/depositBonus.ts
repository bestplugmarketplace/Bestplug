// Extra wallet credit for bigger deposits (shown on /fund, paid in
// lib/neurapayCredit.ts). Highest matching tier wins.
export const DEPOSIT_BONUS_TIERS = [
  { min: 100_000, percent: 10 },
  { min: 50_000, percent: 5 },
  { min: 25_000, percent: 3 },
  { min: 10_000, percent: 2 },
] as const;

export function depositBonusFor(amount: number): { percent: number; bonus: number } {
  const tier = DEPOSIT_BONUS_TIERS.find((t) => amount >= t.min);
  if (!tier) return { percent: 0, bonus: 0 };
  return { percent: tier.percent, bonus: Math.round((amount * tier.percent) / 100) };
}
