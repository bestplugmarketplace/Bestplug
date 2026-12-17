// Single place for the store's name and public address. Set
// NEXT_PUBLIC_SITE_URL (e.g. https://yourdomain.com) in the hosting
// environment variables; the fallback below is only a placeholder.
export const BRAND_NAME = 'BestPlugMarketplace';
export const BRAND_SHORT = 'BestPlug';

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://bestplugmarketplace.com').replace(/\/+$/, '');

// Optional public contact details, shown only when set.
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || '';
export const SUPPORT_PHONE = process.env.NEXT_PUBLIC_SUPPORT_PHONE || '';
