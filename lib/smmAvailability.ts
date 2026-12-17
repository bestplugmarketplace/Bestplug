// Single source of truth for "is SMM actually available to buy right
// now?" - switched from subsstore to boostprovider (see
// lib/boostprovider.ts) - but this stays false until you've actually
// tested a real order, refill, and cancel against the new provider.
// Flip to true once you've confirmed it works - every place that shows
// SMM pricing or processes an order checks this ONE flag, so there's
// nothing else to hunt down.
export const SMM_AVAILABLE = true;

export const SMM_UNAVAILABLE_MESSAGE =
  "SMM services are temporarily unavailable while we provide a better update to your conviniency - check back soon.";
