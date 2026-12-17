import { redirect } from 'next/navigation';

// Logs (HStora) and Accounts (BenOTP) are now shown together on one
// unified page - this redirect exists purely so any existing bookmark,
// shared link, or search result pointing at /logs still lands somewhere
// real instead of breaking.
export default function LogsPageRedirect() {
  redirect('/accounts');
}
