import { describe, it, expect } from 'vitest';
import { computeMarkup } from './pricing';

// computeMarkup is the single function every price shown or charged
// anywhere in the app runs through - a bug here isn't cosmetic, it's
// either undercharging every customer or overcharging every customer,
// which is exactly why it's the first thing worth locking down with a
// real test instead of only ever being checked by eye.
describe('computeMarkup', () => {
  it('adds a positive percentage markup correctly', () => {
    expect(computeMarkup(1000, 10)).toBe(1100);
    expect(computeMarkup(1000, 25)).toBe(1250);
  });

  it('returns the base cost unchanged at 0% markup', () => {
    expect(computeMarkup(1000, 0)).toBe(1000);
  });

  it('handles a negative markup (discount) correctly', () => {
    expect(computeMarkup(1000, -10)).toBe(900);
  });

  it('never lets a markup go below -99%, protecting against a negative or zero price', () => {
    // A -150% markup would otherwise produce a NEGATIVE price - money
    // flowing the wrong direction on every purchase - so this is
    // clamped rather than trusted at face value.
    const result = computeMarkup(1000, -150);
    expect(result).toBeGreaterThan(0);
    expect(result).toBe(computeMarkup(1000, -99));
  });

  it('rounds to 2 decimal places, never an unusable fractional kobo amount', () => {
    const result = computeMarkup(999.999, 13.37);
    expect(result.toString().split('.')[1]?.length ?? 0).toBeLessThanOrEqual(2);
  });
});
