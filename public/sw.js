// Offline cache.
// - SHELL (versioned): the saved index.html, served first for an instant launch, refreshed in the background.
// - ASSETS (never wiped on update): hashed JS/CSS/icons. Old builds' files must survive an update: a launch
//   that started on the old page still loads them, and Vercel 404s an old hash, which used to leave the app
//   stuck on the launch logo.
// - MEDIA: exercise demo photos (/ex/), cached as you view them and capped on their own, so they can
//   never push the app's code out of ASSETS.
const SHELL = 'hevy-shell-v109'
const ASSETS = 'hevy-assets'
const MEDIA = 'hevy-media'
const KEEP_ASSETS = 150
const KEEP_MEDIA = 160

self.addEventListener('install', (e) => {
  self.skipWaiting()
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['/index.html'])))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      const assets = await caches.open(ASSETS)
      for (const key of await caches.keys()) {
        if (key === SHELL || key === ASSETS || key === MEDIA) continue
        // carry hashed files over from older caches before dropping them
        const old = await caches.open(key)
        for (const req of await old.keys()) {
          if (new URL(req.url).pathname.startsWith('/assets/') && !(await assets.match(req))) {
            const res = await old.match(req)
            if (res) await assets.put(req, res)
          }
        }
        await caches.delete(key)
      }
      // oldest first: trim so the store can't grow forever
      const keys = await assets.keys()
      for (const req of keys.slice(0, Math.max(0, keys.length - KEEP_ASSETS))) await assets.delete(req)
      await self.clients.claim()
    })(),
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
              .open(SHELL)
              .then((c) => c.put('/index.html', res.clone()))
              .then(() => res)
          : res,
      ),
    )
    return
  }

  if (req.mode === 'navigate') {
    // Instant launch: serve the saved app shell right away and refresh it in the background.
    // New versions arrive through the in-app update check.
    const fresh = fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone()
        caches.open(SHELL).then((c) => c.put('/index.html', copy))
      }
      return res
    })
    e.waitUntil(fresh.catch(() => undefined))
    e.respondWith(caches.match('/index.html', { cacheName: SHELL }).then((hit) => hit || fresh))
    return
  }

  if (url.pathname.startsWith('/ex/')) {
    e.respondWith(
      caches.open(MEDIA).then((media) =>
        media.match(req).then(
          (hit) =>
            hit ||
            fetch(req).then((res) => {
              if (res.ok) {
                const copy = res.clone()
                e.waitUntil(
                  media
                    .put(req, copy)
                    .then(() => media.keys())
                    .then((keys) => Promise.all(keys.slice(0, Math.max(0, keys.length - KEEP_MEDIA)).map((k) => media.delete(k)))),
                )
              }
              return res
            }),
        ),
      ),
    )
    return
  }

  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(ASSETS).then((c) => c.put(req, copy))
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
