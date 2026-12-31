// Shows alerts, and nothing else: pages are never saved here, so updates still arrive as usual.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let message = {};
  try {
    message = event.data.json();
  } catch {
    // Phones expect every push to show something.
  }
  event.waitUntil(self.registration.showNotification(message.title || "OddsOrbit", {
    body: message.body || "", tag: message.tag, icon: "/icon-512.png", data: { url: message.url || "/" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/", self.location.origin);
  if (url.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (!open) return self.clients.openWindow(url.href);
    await open.focus();
    // Safari may refuse to move a page this script doesn't control.
    return open.navigate(url.href).catch(() => self.clients.openWindow(url.href));
  })());
});
