// Starter list for Admin → Premium & Coins → "Add starter apps".
// Telegram Premium has fixed prices; every other app is quote-only: the
// customer requests a price, which opens a support ticket.

type Seed = {
  slug: string; app: string; icon: string; kind: 'premium' | 'coins'; title: string; description: string;
  recipientLabel: string; recipientPlaceholder: string; recipientHelp?: string; options: string[]; sort: number;
  prices?: number[]; quoteOnly?: boolean;
};

// Apps that need the customer's own login to add premium were removed on
// purpose; we never collect passwords. Any copies already saved are deleted
// by removeRetiredProducts().
export const RETIRED_SLUGS = ['youtube-premium', 'spotify-premium', 'netflix', 'chatgpt-plus', 'x-premium', 'snapchat-plus', 'canva-pro', 'capcut-pro', 'apple-music'];

export const PREMIUM_STARTER: Seed[] = [
  { slug: 'telegram-premium', app: 'Telegram', icon: '✈️', kind: 'premium', title: 'Telegram Premium', description: 'Gifted straight to the account - no login needed.', recipientLabel: 'Telegram username', recipientPlaceholder: '@username', recipientHelp: 'Must be a public username.', options: ['3 Months', '6 Months', '12 Months'], prices: [27100, 36000, 65300], sort: 10 },
  { slug: 'telegram-stars', app: 'Telegram', icon: '⭐', kind: 'coins', title: 'Telegram Stars', description: 'Stars sent to the account.', recipientLabel: 'Telegram username', recipientPlaceholder: '@username', recipientHelp: 'Must be a public username.', options: ['50 Stars', '100 Stars', '250 Stars', '500 Stars', '1,000 Stars', '2,500 Stars'], quoteOnly: true, sort: 11 },
  { slug: 'tiktok-coins', app: 'TikTok', icon: '🎵', kind: 'coins', title: 'TikTok Coins', description: 'Coins added to the TikTok account.', recipientLabel: 'TikTok username', recipientPlaceholder: '@username', options: ['70 Coins', '350 Coins', '700 Coins', '1,400 Coins', '3,500 Coins', '7,000 Coins'], quoteOnly: true, sort: 20 },
  { slug: 'discord-nitro', app: 'Discord', icon: '🎮', kind: 'premium', title: 'Discord Nitro', description: 'Nitro gift for the account.', recipientLabel: 'Discord username', recipientPlaceholder: 'username', options: ['Nitro Basic - 1 month', 'Nitro - 1 month', 'Nitro - 12 months'], quoteOnly: true, sort: 90 },
  { slug: 'free-fire-diamonds', app: 'Free Fire', icon: '🔥', kind: 'coins', title: 'Free Fire Diamonds', description: 'Diamonds sent to the player ID.', recipientLabel: 'Player ID', recipientPlaceholder: '123456789', options: ['100 Diamonds', '310 Diamonds', '520 Diamonds', '1,060 Diamonds', '2,180 Diamonds'], quoteOnly: true, sort: 130 },
  { slug: 'pubg-uc', app: 'PUBG Mobile', icon: '🎯', kind: 'coins', title: 'PUBG Mobile UC', description: 'UC sent to the player ID.', recipientLabel: 'Player ID', recipientPlaceholder: '5123456789', options: ['60 UC', '325 UC', '660 UC', '1,800 UC', '3,850 UC'], quoteOnly: true, sort: 140 },
  { slug: 'codm-cp', app: 'Call of Duty Mobile', icon: '🪖', kind: 'coins', title: 'CODM CP', description: 'CP sent to the player UID.', recipientLabel: 'Player UID', recipientPlaceholder: '6789012345678901234', options: ['80 CP', '420 CP', '880 CP', '2,400 CP'], quoteOnly: true, sort: 150 },
];
