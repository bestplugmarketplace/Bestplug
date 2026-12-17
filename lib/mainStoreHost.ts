// True on the main store (and previews / localhost); false on child-panel
// custom domains. Browser-only.
export function isMainStoreHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.replace(/^www\./, '');
  let site = '';
  try {
    site = new URL(process.env.NEXT_PUBLIC_SITE_URL || '').hostname.replace(/^www\./, '');
  } catch {}
  return host === site || host === 'localhost' || host.endsWith('.vercel.app');
}
