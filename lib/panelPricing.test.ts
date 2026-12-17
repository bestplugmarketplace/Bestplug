import { describe, it, expect } from 'vitest';
import { applyPanelMarkup } from './panelPricing';

// Applied on top of an already-marked-up store price for every Child
// Panel customer, on every page they browse - a bug here means a panel
// owner's earnings are silently wrong on every single sale.
describe('applyPanelMarkup', () => {
  it('adds the panel markup on top of the store price', () => {
    expect(applyPanelMarkup(1000, 20)).toBe(1200);
  });

  it('returns the store price unchanged when there is no panel markup', () => {
    expect(applyPanelMarkup(1000, 0)).toBe(1000);
  });

  it('is a no-op for an ordinary (non-panel) customer', () => {
    // getPanelMarkup returns percent: 0 for anyone not tagged to a
    // panel - this is the exact value that flows into applyPanelMarkup
    // for every regular customer, so it must never alter their price.
    expect(applyPanelMarkup(2500, 0)).toBe(2500);
  });
});
