import { describe, it, expect } from 'vitest';
import { getTierForSpend } from './loyalty';

describe('getTierForSpend', () => {
  it('returns Bronze for zero or low spend', () => {
    expect(getTierForSpend(0).name).toBe('Bronze');
    expect(getTierForSpend(24_999).name).toBe('Bronze');
  });

  it('crosses into each tier exactly at its threshold, not before or after', () => {
    expect(getTierForSpend(24_999).name).toBe('Bronze');
    expect(getTierForSpend(25_000).name).toBe('Silver');
    expect(getTierForSpend(99_999).name).toBe('Silver');
    expect(getTierForSpend(100_000).name).toBe('Gold');
    expect(getTierForSpend(249_999).name).toBe('Gold');
    expect(getTierForSpend(250_000).name).toBe('Platinum');
  });

  it('stays at Platinum for any spend above its threshold', () => {
    expect(getTierForSpend(10_000_000).name).toBe('Platinum');
  });
});
