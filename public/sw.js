// Offline cache: cached app shell first (refreshed in the background), cache-first for hashed assets.
const CACHE = 'hevy-v74'

self.addEventListener('install', (e) => {
  self.skipWaiting()
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/index.html'])))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== location.origin) return
  // version probe: always the network, and it refreshes the saved shell so the reload that follows gets the new build
  if (url.searchParams.has('update-check')) {
    e.respondWith(
      fetch(req).then((res) =>
        res.ok
          ? caches
              .open(CACHE)
              .then((c) => c.put('/index.html', res.clone()))
              .then(() => res)
          : res,
      ),
    )
    return
  }

  if (req.mode === 'navigate') {
    // Instant launch: serve the saved app shell right away and refresh it in the background
    // (network-first made every Home Screen launch wait on the gym's Wi-Fi). New versions arrive
    // through the in-app update check.
    const fresh = fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone()
        caches.open(CACHE).then((c) => c.put('/index.html', copy))
      }
      return res
    })
    e.waitUntil(fresh.catch(() => undefined))
    e.respondWith(caches.match('/index.html').then((hit) => hit || fresh))
    return
  }

  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(req, copy))
          }
          return res
        }),
    ),
  )
})

// tapping the "workout in progress" notification brings the app back
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => 'focus' in c)
      return open ? open.focus() : self.clients.openWindow('/')
    }),
  )
})
