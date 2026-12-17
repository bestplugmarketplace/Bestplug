import { redirect } from 'next/navigation';

// Catalog is now shown together with Accounts and Logs on one unified
// page (including the "IN HOUSE" badge and per-unit preview flow for
// your own stock) - this redirect exists purely so any existing
// bookmark, shared link, or search result pointing at /catalog still
// lands somewhere real instead of breaking. Physical products were
// removed entirely, so there's no longer a shipping-flow reason to
// keep this as a separate page.
export default function CatalogPageRedirect() {
  redirect('/accounts');
}
