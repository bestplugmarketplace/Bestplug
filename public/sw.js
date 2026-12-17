// Minimal push-only service worker. It intentionally does NOT do any
// asset caching/offline-first behavior - the site isn't set up as a full
// PWA, this file's only job is to receive push events and show them, and
// to route a tap on the notification back into the app.

self.addEventListener('push', (event) => {
  let data = { title: 'BestPlugMarketplace', body: 'You have a new notification.' };
  try {
    if (event.data) data = event.data.json();
  } catch {
    // Non-JSON payload - fall back to the default above.
  }

  const options = {
    body: data.body,
    icon: '/logo-mark.png',
    badge: '/logo-mark.png',
    tag: data.tag || 'bestplug',
    data: { url: data.url || '/dashboard' },
  };

  event.waitUntil(self.registration.showNotification(data.title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = event.notification.data?.url || '/dashboard';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes(url) && 'focus' in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow(url);
    })
  );
});
