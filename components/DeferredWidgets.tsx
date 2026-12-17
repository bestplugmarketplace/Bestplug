'use client';
import dynamic from 'next/dynamic';

// Non-essential floating widgets: load their JS after the page is
// interactive instead of in the initial bundle. They render nothing until
// the user needs them, so skipping SSR changes nothing visible.
const SupportWidget = dynamic(() => import('@/components/SupportWidget'), { ssr: false });
const PushOptIn = dynamic(() => import('@/components/PushOptIn'), { ssr: false });
const SocialProofPopup = dynamic(() => import('@/components/SocialProofPopup'), { ssr: false });

export default function DeferredWidgets() {
  return (
    <>
      <SupportWidget />
      <PushOptIn />
      <SocialProofPopup />
    </>
  );
}
