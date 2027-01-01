// Shows push notifications. Loaded by the test page's worker now, and later by the app's own.
self.addEventListener("push", (event) => {
  let notice = {}
  try {
    notice = event.data.json()
  } catch {}
  // Always show something: Safari withdraws the permission from an app that receives a push silently.
  event.waitUntil(
    self.registration.showNotification(notice.title || "Istiqamah", {
      body: notice.body,
      tag: notice.tag,
      icon: "/pwa-192.png",
      data: { url: notice.url || "/" },
    })
  )
})

self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || "/", self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows[0]
      return open ? open.focus().then((w) => w.navigate(url)).catch(() => self.clients.openWindow(url)) : self.clients.openWindow(url)
    })
  )
})
