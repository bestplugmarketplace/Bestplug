import type { BenotpPool } from '@/lib/benotp';

// Each BenOTP server pool gets its own distinct accent color, carried
// from the picker tile all the way through that pool's service/country
// selection, price quote, and buy button - so the color you tapped stays
// consistent as a visual "you are here" cue while you shop that server.
// TigerSMS (Server 1) intentionally keeps the site's base orange brand
// color throughout and isn't part of this map.
export const BENOTP_POOL_COLORS: Record<BenotpPool, string> = {
  usa1: '#3b82f6', // blue
  usa2: '#14b8a6', // teal
  all1: '#a855f7', // purple
  all2: '#ec4899', // pink
};

// Mirrors lib/benotp.ts's poolLabel() but kept here (constants only, no
// axios/env-var code) so client components - like the numbers history list
// - can show a pool's name without bundling lib/benotp's server-only API
// client into client-side JS.
export const BENOTP_POOL_LABELS: Record<BenotpPool, string> = {
  usa1: 'USA Server 1',
  usa2: 'USA Server 2',
  all1: 'All Countries 1',
  all2: 'All Countries 2',
};
