/* UniTask service worker: lets phones show deadline reminders and opens the
 * app when a reminder is tapped. It does not cache anything. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (tabs) => {
    const tab = tabs.find((t) => t.url.split('#')[0] === url.split('#')[0]);
    if (!tab) return self.clients.openWindow(url);
    await tab.focus();
    // navigate() only works for tabs this worker controls; focusing is enough otherwise
    return tab.navigate(url).catch(() => {});
  }));
});
