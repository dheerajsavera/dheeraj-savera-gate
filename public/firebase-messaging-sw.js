/* eslint-disable no-undef */
// Firebase Cloud Messaging background push handler (for iOS PWA 16.4+ and Android Web)
// Replace firebaseConfig below with your free Firebase Spark project keys when going live.
// On Android APK, native push is handled automatically via @capacitor/push-notifications.

self.addEventListener('push', (event) => {
  let payload = { title: 'GateFlow Alert', body: 'New gate activity requires your attention.', data: {} };
  try {
    if (event.data) {
      const json = event.data.json();
      payload = {
        title: json.notification?.title || json.data?.title || payload.title,
        body: json.notification?.body || json.data?.body || payload.body,
        data: json.data || {}
      };
    }
  } catch {
    if (event.data) payload.body = event.data.text();
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icon.svg',
      badge: '/icon.svg',
      vibrate: [200, 100, 200, 100, 200],
      tag: payload.data?.tag || 'gateflow-alert',
      requireInteraction: true,
      data: payload.data
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow('/');
    })
  );
});
