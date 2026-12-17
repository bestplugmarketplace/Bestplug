'use client';
import { useEffect, useState } from 'react';

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
}

// Silent, best-effort opt-in prompt. Renders nothing on unsupported
// browsers (no Notification API, no service worker support) or once the
// user has already answered (granted or denied - re-prompting a "denied"
// user does nothing anyway since only the browser's own site-settings UI
// can undo that, so we don't nag).
export default function PushOptIn() {
  const [visible, setVisible] = useState(false);
  const [subscribing, setSubscribing] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;
    if (Notification.permission !== 'default') return;
    if (localStorage.getItem('pushPromptDismissed') === '1') return;
    if (!localStorage.getItem('token')) return; // only prompt logged-in users

    setVisible(true);
  }, []);

  const subscribe = async () => {
    setSubscribing(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        setVisible(false);
        localStorage.setItem('pushPromptDismissed', '1');
        return;
      }

      const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
      if (!publicKey) {
        console.error('NEXT_PUBLIC_VAPID_PUBLIC_KEY is not set - cannot subscribe to push');
        setVisible(false);
        return;
      }

      const registration = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;

      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });

      const token = localStorage.getItem('token');
      await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ subscription: subscription.toJSON() }),
      });
    } catch (err) {
      console.error('Push subscribe failed:', err);
    } finally {
      setSubscribing(false);
      setVisible(false);
    }
  };

  const dismiss = () => {
    localStorage.setItem('pushPromptDismissed', '1');
    setVisible(false);
  };

  if (!visible) return null;

  return (
    <div className="fixed bottom-[76px] md:bottom-4 left-4 right-4 md:left-auto md:right-4 md:max-w-sm z-40 bg-white border border-gray-200 rounded-xl shadow-lg p-4 flex items-start gap-3">
      <span className="text-2xl">🔔</span>
      <div className="flex-1">
        <p className="text-sm font-semibold text-gray-800">Turn on notifications</p>
        <p className="text-xs text-gray-500 mt-0.5">
          Get notified instantly when an SMS code arrives, an order completes, or support replies.
        </p>
        <div className="flex gap-2 mt-3">
          <button
            onClick={subscribe}
            disabled={subscribing}
            className="text-xs font-semibold bg-[var(--primary)] hover:bg-[var(--primary-dark)] text-white px-3 py-1.5 rounded-lg disabled:opacity-50"
          >
            {subscribing ? 'Enabling...' : 'Enable'}
          </button>
          <button
            onClick={dismiss}
            className="text-xs font-semibold text-gray-500 hover:text-gray-700 px-3 py-1.5"
          >
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
