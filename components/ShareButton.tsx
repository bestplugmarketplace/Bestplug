'use client';

import { useState } from 'react';

interface ShareButtonProps {
  /** Path or full URL of the page to share, e.g. "/accounts/buyacc2_123". */
  url: string;
  title: string;
  className?: string;
  /** Icon only (for tight action bars). */
  compact?: boolean;
}

const ShareIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="18" cy="5" r="3" />
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="19" r="3" />
    <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
  </svg>
);

// Opens the phone's share sheet (WhatsApp, Telegram, etc.). Where that isn't
// available (most desktops) it copies the link instead.
export default function ShareButton({ url, title, className = '', compact = false }: ShareButtonProps) {
  const [copied, setCopied] = useState(false);

  const onShare = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const full = url.startsWith('http') ? url : `${window.location.origin}${url}`;
    const text = `${title} on BestPlugMarketplace`;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: text, text, url: full });
        return;
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return; // user closed the share sheet
    }
    try {
      await navigator.clipboard.writeText(full);
    } catch {
      const t = document.createElement('textarea');
      t.value = full;
      document.body.appendChild(t);
      t.select();
      try { document.execCommand('copy'); } catch { /* ignore */ }
      t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <button
      type="button"
      onClick={onShare}
      aria-label={compact ? 'Share' : undefined}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors ${className}`}
    >
      <ShareIcon />
      {compact ? (copied ? <span className="text-[10px] font-semibold">Copied</span> : null) : copied ? 'Link copied' : 'Share'}
    </button>
  );
}
