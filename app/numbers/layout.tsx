import { ReactNode } from 'react';

// No page-specific metadata export here anymore - this inherits the
// root layout's generateMetadata() instead, which is what makes the
// browser tab show a panel owner's own brand name on their connected
// custom domain. A static override here would have silently defeated
// that for this one page.
export default function NumbersLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
