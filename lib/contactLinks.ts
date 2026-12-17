// Public channels customers can reach us on. Single source of truth for the
// footer and the support page. Each one is hidden until its environment
// variable is set (NEXT_PUBLIC_TELEGRAM_URL, NEXT_PUBLIC_WHATSAPP_CHANNEL_URL,
// NEXT_PUBLIC_WHATSAPP_COMMUNITY_URL).
export const TELEGRAM_URL = process.env.NEXT_PUBLIC_TELEGRAM_URL || '';
export const WHATSAPP_CHANNEL_URL = process.env.NEXT_PUBLIC_WHATSAPP_CHANNEL_URL || '';

// Business details shown in the footer (main store only, not child panels).
// The address is optional (NEXT_PUBLIC_BUSINESS_ADDRESS).
export const BUSINESS_NAME = 'BestPlugMarketplace';
export const BUSINESS_ADDRESS = process.env.NEXT_PUBLIC_BUSINESS_ADDRESS || '';

// WhatsApp community invite. Empty = hidden on /links until it's set.
export const WHATSAPP_COMMUNITY_URL = process.env.NEXT_PUBLIC_WHATSAPP_COMMUNITY_URL || '';
